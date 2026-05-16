'use client'

import React, { useState, useMemo } from 'react'
import {
  HiOutlineSearch,
  HiOutlineCheckCircle,
  HiOutlineXCircle,
  HiOutlineClock,
  HiOutlineTrendingUp,
  HiOutlineUserGroup,
  HiOutlineShieldCheck,
  HiOutlineExclamationCircle,
  HiOutlineArrowRight
} from 'react-icons/hi'
import { cn, Button, Skeleton } from "@sortednow/ui"
import { useAdminVerificationRequests, useAdminApproveEngineer, useAdminRejectEngineer, useAdminEngineers } from '@/hooks/api-hooks'
import { ENDPOINTS } from "@sortednow/api"
import Link from 'next/link'
import { toast } from 'sonner'

const PAGE_SIZE = 10

export default function VerificationPage() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const { data: verifData, isLoading: verifLoading, error: verifError } = useAdminVerificationRequests()
  const { data: engineers, isLoading: engLoading } = useAdminEngineers()
  const { mutate: approveEngineer } = useAdminApproveEngineer()
  const { mutate: rejectEngineer, isPending: isRejecting } = useAdminRejectEngineer()
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false)
  const [rejectionNote, setRejectionNote] = useState('')
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null)

  React.useEffect(() => {
    if (verifData) {
      console.log('[VerificationList] Loaded Requests:', verifData);
    }
  }, [verifData]);

  const verifications = verifData?.verifications || []

  const isLoading = verifLoading || engLoading

  const stats = useMemo(() => {
    const pending = verifications.length || 0
    const total = engineers?.length || 0
    const approved = engineers?.filter((e: any) => e.engineerProfile?.verificationStatus === 'approved' || e.status === 'approved').length || 0
    const rejected = engineers?.filter((e: any) => e.engineerProfile?.verificationStatus === 'rejected' || e.status === 'rejected').length || 0
    const rate = total > 0 ? `${((approved / total) * 100).toFixed(1)}%` : '0%'
    return { pending, rate, rejected }
  }, [verifications, engineers])

  const filteredVerifications = useMemo(() => {
    return verifications.filter((v: any) => {
      const searchStr = `${v.name} ${v.email} ${v.category || v.primarySpecialty}`.toLowerCase()
      return searchStr.includes(search.toLowerCase())
    })
  }, [verifications, search])

  const totalPages = Math.ceil(filteredVerifications.length / PAGE_SIZE)
  const paginatedVerifications = filteredVerifications.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const handleAction = (id: string, status: 'approved' | 'rejected') => {
    // Find the original verification object to see if it has an engineerProfile ID
    const request = verifications.find((v: any) => (v.id || v._id) === id)
    const targetId = request?.engineerProfile?.id || request?.profile?.id || request?.id || request?.engineerProfile?._id || request?.profile?._id || request?._id || id

    if (status === 'rejected' && !isRejectModalOpen) {
      setActiveRequestId(targetId)
      setIsRejectModalOpen(true)
      return
    }

    const action = status === 'approved' ? approveEngineer : rejectEngineer
    const payload = status === 'approved' ? { id: targetId } : { id: targetId, note: rejectionNote }

    console.log(`[VerificationList] Performing ${status} action on targetId:`, targetId);
    console.log('[VerificationList] Original request object:', request);

    action(payload as any, {
      onSuccess: () => {
        toast.success(`Engineer ${status === 'approved' ? 'approved' : 'rejected'} successfully`)
        setIsRejectModalOpen(false)
        setRejectionNote('')
        setActiveRequestId(null)
      },
    })
  }

  if (isLoading) {
    return (
      <div className="p-4 sm:p-8 flex flex-col gap-8 max-w-[1400px] mx-auto">
        <div className="flex flex-col md:flex-row justify-between items-start gap-4">
          <div className="flex flex-col gap-2">
            <div className="h-7 w-36 bg-zinc-200 rounded animate-pulse" />
            <div className="h-4 w-72 bg-zinc-100 rounded animate-pulse" />
          </div>
          <div className="h-12 w-full md:w-96 bg-zinc-100 rounded-xl animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {[1,2,3].map(i => (
            <div key={i} className="p-4 rounded-xl border border-zinc-200 bg-white flex flex-col gap-3 animate-pulse">
              <div className="flex justify-between items-start">
                <div className="flex flex-col gap-2">
                  <div className="h-3 w-32 bg-zinc-100 rounded" />
                  <div className="h-7 w-12 bg-zinc-200 rounded" />
                </div>
                <div className="w-9 h-9 bg-zinc-100 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden animate-pulse">
          <div className="bg-stone-50 border-b border-zinc-200 px-6 py-4 grid grid-cols-4 gap-4">
            {['Applicant','Submitted','Status','Actions'].map(h => (
              <div key={h} className="h-3 w-16 bg-zinc-200 rounded" />
            ))}
          </div>
          {[1,2,3,4,5,6,7,8].map(i => (
            <div key={i} className="px-6 py-4 border-b border-zinc-100 grid grid-cols-4 gap-4 items-center">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-zinc-100 rounded-full shrink-0" />
                <div className="flex flex-col gap-1.5">
                  <div className="h-3 w-24 bg-zinc-200 rounded" />
                  <div className="h-2.5 w-32 bg-zinc-100 rounded" />
                </div>
              </div>
              <div className="h-3 w-20 bg-zinc-100 rounded" />
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 bg-zinc-200 rounded-full" />
                <div className="h-3 w-14 bg-zinc-100 rounded" />
              </div>
              <div className="flex items-center gap-3">
                <div className="w-6 h-6 bg-zinc-100 rounded-full" />
                <div className="w-6 h-6 bg-zinc-100 rounded-full" />
                <div className="w-6 h-6 bg-zinc-100 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (verifError || verifData === null) {
    return (
      <div className="p-8 text-center flex flex-col items-center gap-4">
        <HiOutlineExclamationCircle className="w-12 h-12 text-red-500" />
        <h2 className="text-xl font-semibold text-neutral-700">Verification Fetching Error</h2>
        <p className="text-zinc-600">{(verifError as any)?.message || "Failed to fetch verification requests from the server."}</p>
        <p className="text-xs text-zinc-400">Endpoint: {ENDPOINTS.ADMIN_ENGINEERS.PENDING}</p>
        <Button variant="outline" onClick={() => window.location.reload()}>Retry</Button>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-8 flex flex-col gap-9 max-w-[1400px] mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-neutral-700 text-xl font-semibold font-plus-jakarta leading-8">Verification</h1>
          <p className="text-zinc-600 text-base font-normal font-inter leading-6">
            Manage and review professional registration requests.
          </p>
        </div>
        <div className="relative w-full md:w-96">
          <input
            placeholder="Search resolve"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            className="w-full h-12 px-4 pr-12 rounded-xl border border-zinc-300 text-sm outline-none focus:ring-2 focus:ring-blue-500/10 focus:border-blue-700 transition-all shadow-sm"
          />
          <HiOutlineSearch className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 w-5 h-5" />
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <StatCard
          label="Pending Verifications"
          value={stats.pending}
          icon={<HiOutlineClock className="w-5 h-5 text-zinc-600" />}
        />
        <StatCard
          label="Verification Rate"
          value={stats.rate}
          icon={<HiOutlineShieldCheck className="w-5 h-5 text-zinc-600" />}
        />
        <StatCard
          label="Rejected Professionals"
          value={stats.rejected}
          trendUp={true}
          icon={<HiOutlineXCircle className="w-5 h-5 text-zinc-600" />}
        />
      </div>

      {/* Reject Modal */}
      {isRejectModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="px-6 py-5 border-b border-zinc-100 flex justify-between items-center bg-stone-50">
              <h3 className="text-xl font-bold text-neutral-700">Reject Professional</h3>
              <button 
                onClick={() => {
                  setIsRejectModalOpen(false)
                  setActiveRequestId(null)
                }} 
                className="p-2 hover:bg-zinc-200 rounded-full transition-colors"
              >
                <HiOutlineXCircle className="w-5 h-5 text-zinc-500" />
              </button>
            </div>
            <div className="p-8 flex flex-col gap-6">
              <div className="flex flex-col gap-2">
                <label className="text-sm font-semibold text-neutral-700">Rejection Note</label>
                <textarea 
                  value={rejectionNote}
                  onChange={(e) => setRejectionNote(e.target.value)}
                  placeholder="Explain why this professional is being rejected..."
                  className="w-full h-32 p-4 rounded-xl border border-zinc-300 focus:ring-2 focus:ring-red-500/20 focus:border-red-500 outline-none transition-all text-sm font-inter resize-none"
                />
              </div>
              <div className="flex flex-col gap-3">
                <Button 
                  onClick={() => activeRequestId && handleAction(activeRequestId, 'rejected')}
                  disabled={!rejectionNote.trim() || isRejecting}
                  className="w-full h-12 bg-red-500 hover:bg-red-600 text-white rounded-xl font-semibold shadow-lg shadow-red-500/10"
                >
                  {isRejecting ? 'Rejecting...' : 'Confirm Rejection'}
                </Button>
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setIsRejectModalOpen(false)
                    setActiveRequestId(null)
                  }}
                  className="w-full h-12 rounded-xl"
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Verification Table */}
      <div className="bg-white rounded-xl border border-zinc-300 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-stone-50 border-b border-zinc-300">
                <th className="px-6 py-4 text-neutral-700 text-sm font-semibold font-inter">Applicant</th>
                <th className="px-6 py-4 text-neutral-700 text-sm font-semibold font-inter">Submitted</th>
                <th className="px-6 py-4 text-neutral-700 text-sm font-semibold font-inter">Status</th>
                <th className="px-6 py-4 text-neutral-700 text-sm font-semibold font-inter">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {paginatedVerifications.length > 0 ? paginatedVerifications.map((v: any) => {
                const id = v.id || v._id
                const name = v.name || v.fullName || v.engineer?.name || v.engineer?.fullName || 'Unknown'
                const email = v.email || v.engineer?.email || 'N/A'
                const initials = name.charAt(0).toUpperCase()
                
                return (
                  <tr key={id} className="hover:bg-zinc-50 transition-colors group">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-bold text-sm">
                          {initials}
                        </div>
                        <div className="flex flex-col">
                          <span className="text-neutral-700 text-sm font-medium font-inter">{name}</span>
                          <span className="text-zinc-500 text-xs font-normal font-inter">{email}</span>
                        </div>
                      </div>
                    </td>
                  <td className="px-6 py-4">
                    <span className="text-zinc-600 text-sm font-medium font-inter">
                      {v.createdAt ? new Date(v.createdAt).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : 'N/A'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    {(() => {
                      const vStatus = (v.verificationStatus || v.status || '').toLowerCase()
                      return (
                        <div className="flex items-center gap-2">
                          <div className={cn(
                            "w-2.5 h-2.5 rounded-full",
                            vStatus === 'approved' ? "bg-green-600" : vStatus === 'rejected' ? "bg-red-500" : "bg-zinc-400"
                          )} />
                          <span className={cn(
                            "text-sm font-medium font-inter capitalize",
                            vStatus === 'approved' ? "text-green-700" : vStatus === 'rejected' ? "text-red-600" : "text-zinc-600"
                          )}>
                            {vStatus || 'Pending'}
                          </span>
                        </div>
                      )
                    })()}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-4">
                      {(() => {
                        const isGuarantorVerified = !!(
                          v.guarantorVerification?.verified || 
                          v.engineerProfile?.guarantorVerification?.verified || 
                          v.isGuarantorVerified || 
                          v.guarantorVerified || 
                          v.engineerProfile?.isGuarantorVerified
                        );
                        return (
                          <button
                            disabled={!isGuarantorVerified}
                            onClick={() => handleAction(id, 'approved')}
                            className={cn(
                              "transition-colors",
                              isGuarantorVerified ? "text-green-600 hover:text-green-700" : "text-zinc-300 cursor-not-allowed grayscale"
                            )}
                            title={isGuarantorVerified ? "Approve" : "Guarantor verification pending"}
                          >
                            <HiOutlineCheckCircle className="w-6 h-6" />
                          </button>
                        );
                      })()}
                      <button
                        onClick={() => handleAction(id, 'rejected')}
                        className="text-red-400 hover:text-red-500 transition-colors"
                        title="Reject"
                      >
                        <HiOutlineXCircle className="w-6 h-6" />
                      </button>
                      <Link
                        href={`/verification/${id}`}
                        className="text-amber-600 hover:text-amber-700 transition-colors"
                        title="View Details"
                      >
                        <HiOutlineArrowRight className="w-6 h-6" />
                      </Link>
                    </div>
                  </td>
                </tr>
              )}) : (
                <tr>
                  <td colSpan={4} className="px-6 py-24 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <HiOutlineUserGroup className="w-12 h-12 text-zinc-300" />
                      <p className="text-zinc-500 font-inter text-lg">No verification requests found.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-2 mt-4">
            <p className="text-sm text-zinc-500">Showing {((page - 1) * PAGE_SIZE) + 1}–{Math.min(page * PAGE_SIZE, filteredVerifications.length)} of {filteredVerifications.length} items</p>
            <div className="flex items-center gap-2">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="px-3 py-1.5 text-sm border border-zinc-200 rounded-lg text-zinc-600 hover:bg-zinc-50 disabled:opacity-40 disabled:cursor-not-allowed">Previous</button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                <button key={p} onClick={() => setPage(p)} className={cn("w-8 h-8 text-sm rounded-lg font-medium", p === page ? "bg-blue-700 text-white" : "border border-zinc-200 text-zinc-600 hover:bg-zinc-50")}>{p}</button>
              ))}
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="px-3 py-1.5 text-sm border border-zinc-200 rounded-lg text-zinc-600 hover:bg-zinc-50 disabled:opacity-40 disabled:cursor-not-allowed">Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function StatCard({ label, value, trend, trendUp, icon }: any) {
  return (
    <div className="p-4 rounded-xl border border-zinc-300 bg-white flex flex-col gap-3 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex justify-between items-start">
        <div className="flex flex-col gap-1">
          <span className="text-neutral-700 text-sm font-normal font-inter leading-5">{label}</span>
          <span className="text-neutral-700 text-2xl font-bold font-plus-jakarta leading-8">{value}</span>
        </div>
        <div className="p-2 rounded-lg bg-stone-50 border border-zinc-100 shadow-inner">
          {icon}
        </div>
      </div>
      {trend && (
        <div className="flex items-center gap-1">
          <div className="flex items-center gap-0.5">
            <HiOutlineTrendingUp className={cn("w-4 h-4", trendUp ? "text-green-500" : "text-red-500 rotate-180")} />
          </div>
          <span className={cn("text-xs font-medium font-inter leading-4", trendUp ? "text-green-700" : "text-red-700")}>{trend}</span>
        </div>
      )}
    </div>
  )
}

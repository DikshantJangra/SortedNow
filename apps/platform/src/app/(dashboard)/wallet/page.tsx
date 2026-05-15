'use client'

import React from 'react'
import { WalletBalanceCard } from '@/features/wallet/components/wallet-balance-card'
import { WalletStatCard } from '@/features/wallet/components/wallet-stat-card'
import { BankDetailsSection } from '@/features/wallet/components/bank-details-section'
import { TransactionHistory } from '@/features/wallet/components/transaction-history'
import { 
  useAuthSession, 
  useWallet, 
  useWalletStatistics, 
  useWalletTransactions, 
  useVerifyDeposit, 
  useUserProfile 
} from '@/hooks/api-hooks'
import { Skeleton } from "@sortednow/ui"
import { format } from 'date-fns'
import { FundWalletModal } from '@/features/wallet/components/fund-wallet-modal'
import { AddBankModal } from '@/features/wallet/components/add-bank-modal'
import { WithdrawModal } from '@/features/wallet/components/withdraw-modal'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

export default function WalletPage() {
  const [isFundingModalOpen, setIsFundingModalOpen] = React.useState(false)
  const [isBankModalOpen, setIsBankModalOpen] = React.useState(false)
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = React.useState(false)
  const [selectedBank, setSelectedBank] = React.useState<any>(null)

  // Auto-open fund modal if redirected from emergency booking
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('fund') === 'true') {
      setIsFundingModalOpen(true)
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [])

  const { data: session, isPending: sessionPending } = useAuthSession()
  const { data: userProfile, isPending: userProfilePending } = useUserProfile()
  const { data: wallet, isPending: walletPending } = useWallet()
  const { data: stats, isPending: statsPending } = useWalletStatistics()
  const { data: transactions, isPending: transactionsPending } = useWalletTransactions()

  // Payment Verification Logic
  const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
  const reference = searchParams?.get('reference') || searchParams?.get('trxref')
  const { data: verificationResult, isLoading: isVerifying } = useVerifyDeposit(reference || '')
  const queryClient = useQueryClient()
  const [hasShownSuccess, setHasShownSuccess] = React.useState(false)

  React.useEffect(() => {
    if (verificationResult) {
      if (verificationResult.success && !hasShownSuccess) {
        toast.success('Wallet Funded Successfully!', {
          description: `₦${verificationResult.amount.toLocaleString()} has been added to your balance.`
        })
        setHasShownSuccess(true)
        // Clean up URL
        window.history.replaceState({}, '', window.location.pathname)
        // Refresh data
        queryClient.invalidateQueries({ queryKey: ['wallet'] })
        queryClient.invalidateQueries({ queryKey: ['wallet-transactions'] })
        queryClient.invalidateQueries({ queryKey: ['wallet-statistics'] })
      } else if (verificationResult.success === false && !hasShownSuccess) {
        toast.error('Deposit Verification Failed', {
          description: verificationResult.message || 'We could not verify your deposit. Please contact support.'
        })
        setHasShownSuccess(true)
        window.history.replaceState({}, '', window.location.pathname)
      }
    }
  }, [verificationResult, hasShownSuccess, queryClient])

  const isDataPending = sessionPending || userProfilePending || walletPending || statsPending || transactionsPending || isVerifying

  if (isDataPending) {
    return (
      <div className="flex flex-col gap-8 max-w-6xl mx-auto animate-pulse p-6">
        <div className="h-10 w-48 bg-zinc-100 rounded-lg" />
        <div className="h-4 w-96 bg-zinc-50 rounded-lg" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-4">
          <div className="lg:col-span-5 flex flex-col gap-6">
            <Skeleton className="h-64 w-full rounded-2xl" />
            <div className="grid grid-cols-2 gap-4">
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
            <Skeleton className="h-40 w-full rounded-2xl" />
          </div>
          <div className="lg:col-span-7">
            <Skeleton className="h-[600px] w-full rounded-2xl" />
          </div>
        </div>
      </div>
    )
  }

  const user = session?.user
  const isWorker = userProfile?.user?.role === 'worker'
  const isVerified = !!(
    (userProfile?.user as any)?.isVerified ||
    (userProfile?.user as any)?.status === 'verified' ||
    userProfile?.engineerProfile?.isVerified ||
    userProfile?.engineerProfile?.verificationStatus === 'approved'
  )
  const profileStatus = (userProfile?.user as any)?.status

  // Map API transactions to UI format
  const mappedTransactions = transactions?.map((t: any) => {
    let type: 'Top-up' | 'Refund' | 'Booking' | 'Withdrawal' = 'Booking'
    if (t.type === 'deposit') type = 'Top-up'
    else if (t.type === 'refund') type = 'Refund'
    else if (t.type === 'withdrawal') type = 'Withdrawal'
    else if (t.type === 'escrow_hold' || t.type === 'payment') type = 'Booking'

    return {
      id: t.id,
      referenceId: t.reference || `REF-${t.id.slice(-8).toUpperCase()}`,
      type,
      amount: t.amount || 0,
      date: t.createdAt ? format(new Date(t.createdAt), 'MMM d, yyyy') : 'Today',
      time: t.createdAt ? format(new Date(t.createdAt), 'p') : '',
      description: t.description || (type === 'Top-up' ? 'Wallet Top-up' : 'Service Payment'),
      status: t.status
    }
  }) || []

  const handleOpenBankModal = (bank?: any) => {
    setSelectedBank(bank || null)
    setIsBankModalOpen(true)
  }

  return (
    <div className="flex flex-col gap-6 md:gap-8 max-w-6xl mx-auto pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-neutral-700 text-xl md:text-2xl font-bold font-['Plus_Jakarta_Sans'] leading-8">My Wallet</h1>
        <p className="text-zinc-500 text-sm md:text-base font-normal leading-6">
          Manage your funds, view transaction history, and fund your escrow safely.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8">
        {/* Left Column: Balance and Stats */}
        <div className="lg:col-span-5 flex flex-col gap-5 md:gap-6">
          <WalletBalanceCard 
            balance={wallet?.balance || 0} 
            email={user?.email || ''} 
            isWorker={isWorker}
            onAction={() => isWorker ? setIsWithdrawModalOpen(true) : setIsFundingModalOpen(true)}
          />
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <WalletStatCard 
              label="Total withdrawal" 
              amount={wallet?.totalWithdrawals || 0} 
              type="withdrawal" 
            />
            <WalletStatCard 
              label={isWorker ? "Total earned" : "Total spent"} 
              amount={isWorker ? (wallet?.totalDeposits || 0) : (wallet?.totalSpent || 0)} 
              type={isWorker ? "earned" : "withdrawal"} 
            />
          </div>

          <BankDetailsSection onAdd={handleOpenBankModal} />
        </div>

        {/* Right Column: Transaction History */}
        <div className="lg:col-span-7 flex flex-col">
          <TransactionHistory transactions={mappedTransactions} />
        </div>
      </div>

      {isFundingModalOpen && (
        <FundWalletModal 
          onClose={() => setIsFundingModalOpen(false)} 
          onAddBank={() => {
            setIsFundingModalOpen(false)
            setIsBankModalOpen(true)
          }}
        />
      )}
      
      {isBankModalOpen && (
        <AddBankModal 
          onClose={() => {
            setIsBankModalOpen(false)
            setSelectedBank(null)
          }} 
          initialData={selectedBank}
        />
      )}

      {isWithdrawModalOpen && (
        <WithdrawModal 
          onClose={() => setIsWithdrawModalOpen(false)} 
          availableBalance={wallet?.balance || 0}
        />
      )}
    </div>
  )
}

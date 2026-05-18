'use client'

import React, { useState } from 'react'
import { ProfileSummaryCard } from '@/components/shared/profile-summary-card'
import { PersonalInfoTab } from '@/features/profile/components/personal-info-tab'
import { MyServicesTab } from '@/features/profile/components/my-services-tab'
import { BookingHistoryList } from '@/features/profile/components/booking-history-list'
import { ReviewsGivenList } from '@/features/profile/components/reviews-given-list'
import { useAuthSession, useUserProfile, useUserBookings, useEngineerMyBookings } from '@/hooks/api-hooks'
import { format } from 'date-fns'
import { Skeleton, formatImageUrl } from "@sortednow/ui"
import { getDicebearUrl } from '@/lib/constants'
type TabType = 'Personal Info' | 'My Services' | 'Booking History' | 'Reviews Given'

export default function ProfilePage() {
  const [activeTab, setActiveTab] = useState<TabType>('Personal Info')
  const { data: session, isPending: sessionPending } = useAuthSession()
  const { data: profile, isPending: profilePending } = useUserProfile()
  const { data: customerBookings } = useUserBookings()
  const { data: engineerBookings } = useEngineerMyBookings()

  const isDataPending = sessionPending || profilePending

  if (isDataPending) {
    return (
      <div className="max-w-6xl mx-auto flex flex-col gap-6 md:gap-8 animate-pulse">
        <div className="space-y-3">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-6 w-96 max-w-full" />
        </div>
        <div className="flex flex-col lg:flex-row gap-6 md:gap-8">
          <div className="flex-1 h-[400px] bg-white border border-zinc-200 rounded-2xl" />
          <div className="w-full lg:w-80 h-96 bg-white border border-zinc-200 rounded-2xl" />
        </div>
      </div>
    )
  }

  const user = profile?.user || session?.user
  
  // Robust worker role check
  const isWorker = user?.role === 'worker' || user?.role === 'Work as a Professional' || user?.role === 'engineer'

  // Detailed console logging as requested by the user
  console.log('--- PROFILE PAGE DEBUG ---', {
    rawProfile: profile,
    rawSession: session,
    resolvedUser: user,
    isWorker,
    homeAddress: user?.homeAddress,
    engineerProfile: profile?.engineerProfile
  })

  const bookings = isWorker ? engineerBookings : customerBookings

  const completedBookings = bookings?.filter((b: any) => b.status?.toLowerCase() === 'completed')?.length || 0

  const tabs: TabType[] = isWorker
    ? ['Personal Info', 'My Services', 'Booking History', 'Reviews Given']
    : ['Personal Info', 'Booking History', 'Reviews Given']

  const profileData = {
    fullName: user?.name || 'User',
    email: user?.email || '',
    phone: user?.phone || 'Not provided',
    country: user?.homeAddress?.country || '',
    city: user?.homeAddress?.city || '',
    state: user?.homeAddress?.state || '',
    address: user?.homeAddress?.street || '',
    latitude: user?.homeAddress?.latitude,
    longitude: user?.homeAddress?.longitude,
    bio: user?.bio || '',
    role: user?.role || 'user',
    memberSince: user?.createdAt ? format(new Date(user.createdAt), 'MMM yyyy') : 'Recently',
    avatarUrl: user?.image ? formatImageUrl(user.image) : getDicebearUrl(user?.name)
  }

  const renderTabContent = () => {
    switch (activeTab) {
      case 'Personal Info':
        return <PersonalInfoTab {...profileData} hasEngineerProfile={!!profile?.engineerProfile} />
      case 'My Services':
        return <MyServicesTab />
      case 'Booking History':
        return <BookingHistoryList />
      case 'Reviews Given':
        return <ReviewsGivenList />
      default:
        return null
    }
  }

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-6 md:gap-8 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-neutral-700 text-xl md:text-2xl font-bold font-['Plus_Jakarta_Sans'] leading-8">My Profile</h1>
        <p className="text-zinc-500 text-sm md:text-base font-normal leading-6">
          Manage your personal information and track your activities on SortedNow.
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 md:gap-8 items-start">
        {/* Main Content Area */}
        <div className="w-full flex-1 bg-white rounded-2xl border border-zinc-200 overflow-hidden self-stretch lg:self-start order-2 lg:order-1">
          {/* Tabs */}
          <div className="px-4 md:px-8 border-b border-zinc-200 flex gap-4 md:gap-8 overflow-x-auto no-scrollbar">
            {tabs.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`py-4 text-xs md:text-sm font-medium transition-all relative whitespace-nowrap ${
                  activeTab === tab 
                    ? 'text-blue-700 border-b-2 border-blue-700 font-semibold' 
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className="p-4 md:p-8 min-h-[300px] md:min-h-[400px]">
            {renderTabContent()}
          </div>
        </div>

        {/* Right Side Profile Card */}
        <div className="w-full lg:w-80 order-1 lg:order-2">
          <ProfileSummaryCard 
            fullName={profileData.fullName}
            email={profileData.email}
            phone={profileData.phone}
            location={profileData.city}
            memberSince={profileData.memberSince}
            avatarUrl={profileData.avatarUrl}
            completedJobs={completedBookings}
          />
        </div>
      </div>
    </div>
  )
}

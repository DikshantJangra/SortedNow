import Image from "next/image"
import { Suspense } from "react"
import { LoginForm } from "@/features/auth/components/login-form"

export const metadata = {
  title: "Sign In | SortedNow",
  description: "Access your SortedNow account to manage your bookings and services.",
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-50 p-0 sm:p-4 font-inter">
      <div className="relative flex w-full max-w-[1234px] min-h-screen sm:min-h-0 sm:h-auto lg:h-[864px] overflow-hidden sm:rounded-[20px] bg-white sm:shadow-xl">
        {/* Left Side */}
        <div className="relative hidden w-1/2 h-full lg:block">
          <Image
            src="/signup_work.svg"
            alt="SortedNow Services"
            fill
            className="object-cover"
            priority
            sizes="(max-width: 1024px) 100vw, 50vw"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-end p-16">
            <div className="flex flex-col gap-6">
              <div className="h-1.5 w-16 bg-blue-700 rounded-full" />
              <h2 className="text-5xl font-bold font-heading leading-tight text-white">
                Quality home <br />
                care, simplified.
              </h2>
              <p className="text-lg text-zinc-300 max-w-sm leading-relaxed">
                Connect with verified experts for all your home maintenance and repair needs in seconds.
              </p>
            </div>
          </div>
        </div>

        {/* Right Side */}
        <div className="flex w-full h-full lg:w-1/2">
          <div className="flex w-full h-full items-center justify-center py-8 px-4 sm:py-10 sm:px-8">
            <div className="flex h-full w-full max-w-[500px] flex-col overflow-y-auto rounded-[20px] bg-white p-4 sm:p-6 lg:p-8 scrollbar-hide">
              <Suspense fallback={<div className="flex h-full items-center justify-center">Loading...</div>}>
                <LoginForm />
              </Suspense>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}

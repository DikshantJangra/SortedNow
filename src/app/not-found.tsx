'use client'

import React from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { motion } from 'framer-motion'
import { HiOutlineArrowLeft, HiOutlineHome } from 'react-icons/hi'

export default function NotFound() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 relative overflow-hidden">
      {/* Background Decorative Elements */}
      <div className="absolute top-0 left-0 w-full h-full pointer-events-none overflow-hidden">
        <div className="absolute -top-[10%] -left-[10%] w-[40%] h-[40%] bg-blue-100/50 rounded-full blur-[120px]" />
        <div className="absolute -bottom-[10%] -right-[10%] w-[40%] h-[40%] bg-emerald-100/50 rounded-full blur-[120px]" />
      </div>

      <div className="max-w-2xl w-full text-center space-y-8 relative z-10">
        {/* Illustration */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="relative w-full aspect-square max-w-[400px] mx-auto"
        >
          <Image
            src="/assets/404-illustration.png"
            alt="404 - Page not found"
            fill
            className="object-contain"
            priority
          />
        </motion.div>

        {/* Text Content */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="space-y-4"
        >
          <h1 className="text-slate-900 text-4xl md:text-5xl font-bold font-heading tracking-tight">
            Lost in <span className="text-blue-700">Transition?</span>
          </h1>
          <p className="text-zinc-600 text-lg md:text-xl font-normal font-inter max-w-lg mx-auto leading-relaxed">
            It seems the blueprint for this page has gone missing. Don't worry, our pros are on it!
          </p>
        </motion.div>

        {/* Action Buttons */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="flex flex-col sm:flex-row gap-4 justify-center items-center pt-4"
        >
          <Link href="/">
            <button className="h-12 px-8 rounded-xl bg-blue-700 text-white font-medium font-inter flex items-center gap-2 hover:bg-blue-800 transition-all hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-blue-700/10">
              <HiOutlineHome className="w-5 h-5" />
              Back to Home
            </button>
          </Link>
          <button 
            onClick={() => window.history.back()}
            className="h-12 px-8 rounded-xl border border-zinc-300 bg-white text-zinc-700 font-medium font-inter flex items-center gap-2 hover:bg-zinc-50 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <HiOutlineArrowLeft className="w-5 h-5" />
            Go Back
          </button>
        </motion.div>

        {/* Support Link */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.6 }}
          className="text-zinc-500 text-sm font-normal pt-8"
        >
          Need help? <Link href="/contact" className="text-blue-700 font-semibold hover:underline">Contact our support team</Link>
        </motion.p>
      </div>

      {/* Brand Watermark */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 opacity-30 select-none">
        <img src="/sortednow.svg" alt="Resolv" className="h-8 grayscale" />
      </div>
    </div>
  )
}

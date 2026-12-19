"use client";

import Link from 'next/link';
import { useState } from 'react';

export default function CookingPage() {
  // Now tracks both the image source and its specific caption
  const [selectedImage, setSelectedImage] = useState(null);

  return (
    <>
      <div className="min-h-screen bg-white text-black p-10 md:p-20 flex flex-col md:flex-row font-mono">
        
        {/* Left Sidebar */}
        <div className="md:w-1/4 flex flex-col gap-4 mb-10 md:mb-0">
          <div>
            <h1 className="font-bold text-xl mb-8">j_fu</h1>
          </div>
          
          <Link href="/" className="hover:underline">home</Link>
          <Link href="/#projects" className="hover:underline">about</Link>
          <Link href="/#contact" className="hover:underline"></Link>
          
          <br />
          <br />

          {/* Location Section */}
          <div className="flex flex-col gap-3">
            <span>landscape</span>
            <div className="flex flex-col gap-3 pl-4 text-sm text-gray-700">
              <Link href="/photos/vancouver" className="hover:underline">vancouver</Link>
              <Link href="/photos/singapore" className="hover:underline">singapore</Link>
              <Link href="/photos/oregon" className="hover:underline">oregon</Link>
              <Link href="/photos/california" className="hover:underline">california</Link>
            </div>
          </div>

          <Link href="/photos/cooking" className="hover:underline font-bold">cooking</Link>

        </div>

        {/* Right Gallery Section */}
        <div className="md:w-3/4 flex flex-col">
          <div className="text-center mb-12">
            <h2 className="font-bold">kitchen</h2>
            <p className="text-sm mt-2">welcome to my cooking page!</p>
          </div>

          {/* 3-Column Image Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
              
              <div 
                className="flex flex-col gap-4 cursor-pointer hover:opacity-80 transition-opacity" 
                onClick={() => setSelectedImage({ src: "/cooking_1.jpeg", caption: "singapore laksa" })}
              >
                <img src="/cooking_1.jpeg" alt="Korean Cuisine" className="w-full h-auto object-cover aspect-[4/5]" />
                <p className="text-sm text-gray-600 text-center">singapore laksa</p>
              </div>

              <div 
                className="flex flex-col gap-4 cursor-pointer hover:opacity-80 transition-opacity" 
                onClick={() => setSelectedImage({ src: "/cooking_2.jpeg", caption: "boeuf bourguignon" })}
              >
                <img src="/cooking_2.jpeg" alt="Coffee" className="w-full h-auto object-cover aspect-[4/5]" />
                <p className="text-sm text-gray-600 text-center">boef bourguignon</p>
              </div>

              <div 
                className="flex flex-col gap-4 cursor-pointer hover:opacity-80 transition-opacity" 
                onClick={() => setSelectedImage({ src: "/cooking_3.jpeg", caption: "caprese + mandarin orange salad" })}
              >
                <img src="/cooking_3.jpeg" alt="Prep" className="w-full h-auto object-cover aspect-[4/5]" />
                <p className="text-sm text-gray-600 text-center">caprese + mandarin orange salad</p>
              </div>

              <div 
                className="flex flex-col gap-4 cursor-pointer hover:opacity-80 transition-opacity" 
                onClick={() => setSelectedImage({ src: "/cooking_4.jpeg", caption: "caption 4" })}
              >
                <img src="/cooking_4.jpeg" alt="Caption 4" className="w-full h-auto object-cover aspect-[4/5]" />
                <p className="text-sm text-gray-600 text-center">caption 4</p>
              </div>
              
              <div 
                className="flex flex-col gap-4 cursor-pointer hover:opacity-80 transition-opacity" 
                onClick={() => setSelectedImage({ src: "/cooking_5.jpeg", caption: "caption 5" })}
              >
                <img src="/cooking_5.jpeg" alt="Caption 5" className="w-full h-auto object-cover aspect-[4/5]" />
                <p className="text-sm text-gray-600 text-center">caption 5</p>
              </div>

              <div 
                className="flex flex-col gap-4 cursor-pointer hover:opacity-80 transition-opacity" 
                onClick={() => setSelectedImage({ src: "/cooking_6.jpeg", caption: "caption 6" })}
              >
                <img src="/cooking_6.jpeg" alt="Caption 6" className="w-full h-auto object-cover aspect-[4/5]" />
                <p className="text-sm text-gray-600 text-center">caption 6</p>
              </div>

              <div 
                className="flex flex-col gap-4 cursor-pointer hover:opacity-80 transition-opacity" 
                onClick={() => setSelectedImage({ src: "/main_9.jpeg", caption: "caption 7" })}
              >
                <img src="/main_9.jpeg" alt="Caption 7" className="w-full h-auto object-cover aspect-[4/5]" />
                <p className="text-sm text-gray-600 text-center">caption 7</p>
              </div>

              <div 
                className="flex flex-col gap-4 cursor-pointer hover:opacity-80 transition-opacity" 
                onClick={() => setSelectedImage({ src: "/main_5.jpeg", caption: "caption 8" })}
              >
                <img src="/main_5.jpeg" alt="Caption 8" className="w-full h-auto object-cover aspect-[4/5]" />
                <p className="text-sm text-gray-600 text-center">caption 8</p>
              </div>

              <div 
                className="flex flex-col gap-4 cursor-pointer hover:opacity-80 transition-opacity" 
                onClick={() => setSelectedImage({ src: "/main_6.jpeg", caption: "caption 9" })}
              >
                <img src="/main_6.jpeg" alt="Caption 9" className="w-full h-auto object-cover aspect-[4/5]" />
                <p className="text-sm text-gray-600 text-center">caption 9</p>
              </div>

          </div>
        </div>
      </div>

      {/* Full Screen Modal */}
      {selectedImage && (
        <div 
          className="fixed inset-0 bg-white/95 flex items-center justify-center z-50 p-4 cursor-pointer"
          onClick={() => setSelectedImage(null)}
        >
          {/* Thin, minimal X pinned absolutely to the top right of the viewport */}
          <button 
            className="fixed top-8 right-8 p-2 text-gray-400 hover:text-black transition-colors"
            onClick={(e) => {
              e.stopPropagation(); 
              setSelectedImage(null);
            }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          <div className="relative max-w-5xl w-full h-full flex flex-col items-center justify-center">
            <img 
              src={selectedImage.src} 
              alt={selectedImage.caption} 
              className="max-w-full max-h-[85vh] object-contain"
            />
            {/* Shows the caption below the full-screen image */}
            <p className="mt-6 text-sm text-gray-500 text-center font-mono">
              {selectedImage.caption}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
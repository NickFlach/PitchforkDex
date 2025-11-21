import React, { useRef, useEffect } from "react";
import { motion } from "framer-motion";
import { useLocation } from "wouter";
import ninjaVideo from "@assets/generated_videos/anime_ninja_pitchforks_seamless_loop.mp4";
import { DEX_CONTRACT_ADDRESS } from "@/config";

export default function Landing() {
  const [, setLocation] = useLocation();
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const videoElement = videoRef.current;
    if (!videoElement) return;

    const handleEnded = () => {
      videoElement.currentTime = 0;
      videoElement.play();
    };

    videoElement.addEventListener("ended", handleEnded);
    return () => videoElement.removeEventListener("ended", handleEnded);
  }, []);

  return (
    <div className="relative w-full h-screen overflow-hidden bg-black text-white">
      <style>{`
        @keyframes stockTicker {
          0% { transform: translateY(0px); }
          10% { transform: translateY(-15px); }
          20% { transform: translateY(-5px); }
          30% { transform: translateY(-25px); }
          40% { transform: translateY(-10px); }
          50% { transform: translateY(-35px); }
          60% { transform: translateY(-20px); }
          70% { transform: translateY(-40px); }
          80% { transform: translateY(-28px); }
          90% { transform: translateY(-45px); }
          100% { transform: translateY(-35px); }
        }
        .ninja-video-container {
          animation: stockTicker 4s ease-in-out infinite;
        }
      `}</style>
      {/* Background Video with Overlay */}
      <div className="absolute inset-0 z-0 ninja-video-container">
        <video 
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover opacity-60"
          src={ninjaVideo}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-red-900/30 mix-blend-multiply" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,black_100%)]" />
        <div className="absolute inset-0 bg-red-900/10 mix-blend-overlay animate-pulse-glow" />
      </div>

      {/* Content */}
      <div className="relative z-10 flex flex-col items-center justify-center h-full px-4 text-center space-y-12">
        
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.5, ease: "easeOut" }}
          className="space-y-4"
        >
          <h1 className="text-6xl md:text-9xl font-heading tracking-tighter text-red-600 drop-shadow-[0_0_15px_rgba(220,38,38,0.8)] uppercase">
            Pitchforks
          </h1>
          <p className="text-xl md:text-2xl font-mono text-red-200/80 tracking-widest uppercase max-w-3xl mx-auto">
            A tool for humanity
          </p>
        </motion.div>

        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 1, duration: 0.8 }}
        >
          <button
            onClick={() => setLocation("/dex")}
            className="group relative px-12 py-6 bg-transparent border-2 border-red-600 text-red-500 font-heading text-2xl uppercase tracking-widest overflow-hidden transition-all duration-300 hover:text-black hover:bg-red-600 hover:shadow-[0_0_40px_rgba(220,38,38,0.6)]"
          >
            <span className="relative z-10">Engage</span>
            <div className="absolute inset-0 bg-red-600/10 group-hover:bg-red-600 transition-all duration-300" />
            {/* Pulse Effect */}
            <div className="absolute inset-0 border-2 border-red-600 animate-ping opacity-20" />
          </button>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 2, duration: 2 }}
          className="absolute bottom-10 text-xs font-mono text-red-900/60"
        >
          POWERED BY NEO X &bull; CONTRACT: {DEX_CONTRACT_ADDRESS.slice(0, 10)}...{DEX_CONTRACT_ADDRESS.slice(-4)}
        </motion.div>
      </div>

      {/* Vignette & Grain */}
      <div className="absolute inset-0 pointer-events-none bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 mix-blend-overlay" />
    </div>
  );
}

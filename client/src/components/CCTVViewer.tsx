import React, { useEffect, useRef, useState } from "react";
// @ts-ignore (JSMpeg kadang tidak punya type definition resmi)
import JSMpeg from "@cycjimmy/jsmpeg-player";
import { AlertTriangle, Loader2, VideoOff } from "lucide-react";

type SmartCCTVProps = {
  camera: {
    id: number;
    name: string;
    type: string; // "RTSP" | "WEBCAM"
    wsPort?: number;
    status?: string;
  };
};

export default function SmartCCTV({ camera }: SmartCCTVProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null); 
  const videoRef = useRef<HTMLVideoElement>(null); 
  
  const [detections, setDetections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAlerting, setIsAlerting] = useState(false); // State untuk border merah

  // --- LOGIC SUARA ---
  const lastSpeakTime = useRef<number>(0);
  const SPEAK_COOLDOWN = 10000; // 10 detik jeda antar suara

  // Helper TTS Bahasa Indonesia: tunggu voice id-ID lalu speak
  async function getIndonesianVoice(): Promise<SpeechSynthesisVoice | null> {
    return new Promise((resolve) => {
      const findVoice = (voices: SpeechSynthesisVoice[]) => {
        return (
          voices.find(v => v.lang === 'id-ID' && /google|dina|indonesia|megan|olivia/i.test(v.name)) ||
          voices.find(v => v.lang === 'id-ID') ||
          voices.find(v => v.lang.startsWith('id'))
        ) || null;
      };

      const voices = window.speechSynthesis.getVoices();
      if (voices.length) return resolve(findVoice(voices));
      window.speechSynthesis.onvoiceschanged = () => resolve(findVoice(window.speechSynthesis.getVoices()));
    });
  }

  const speakIndo = async (text: string, opts?: { rate?: number; pitch?: number }) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'id-ID';
    utterance.rate = opts?.rate ?? 0.95;
    utterance.pitch = opts?.pitch ?? 1.2;
    utterance.volume = 1.0;
    const voice = await getIndonesianVoice();
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
  };

  const MISSING_LABELS: Record<string, string> = {
    helmet: "helm",
    vest: "rompi",
    gloves: "sarung tangan",
    boots: "sepatu",
    mask: "masker",
  };

  const normalizeKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

  const mapItemLabel = (item: string) => {
    const key = normalizeKey(item);
    if (MISSING_LABELS[key]) return MISSING_LABELS[key];
    // fallback: lowercased word, nicer than all-caps
    return item.charAt(0).toLowerCase() + item.slice(1).toLowerCase();
  };

  const formatMissingList = (items: string[]) => {
    const unique = Array.from(new Set(items || [])).map(mapItemLabel).filter(Boolean);
    if (unique.length === 0) return "";
    if (unique.length === 1) return unique[0];
    if (unique.length === 2) return `${unique[0]} dan ${unique[1]}`;
    return `${unique.slice(0, -1).join(', ')}, dan ${unique[unique.length - 1]}`;
  };
  // 1. SETUP PLAYER
  useEffect(() => {
    let player: any;
    setLoading(true);
    setError(null);

    console.log(`🎥 Initializing Camera: ${camera.name} | Type: ${camera.type}`);

    // --- KASUS A: WEBCAM ---
    if (camera.type === "WEBCAM") {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        navigator.mediaDevices
          .getUserMedia({ video: true })
          .then((stream) => {
            if (videoRef.current) {
              videoRef.current.srcObject = stream;
              setLoading(false);
            }
          })
          .catch((err) => {
            console.error("Webcam Error:", err);
            setError("Izin kamera ditolak");
            setLoading(false);
          });
      } else {
        setError("Browser tidak support webcam");
        setLoading(false);
      }
    } 
    
    // --- KASUS B: RTSP (JSMpeg) ---
    else if (camera.type === "RTSP") {
      if (!camera.wsPort) {
        setError("Port Stream tidak tersedia");
        setLoading(false);
        return;
      }

      const url = `ws://localhost:${camera.wsPort}`;
      console.log(`Connecting JSMpeg to ${url}...`);

      if (canvasRef.current) {
        try {
          player = new JSMpeg.Player(url, {
            canvas: canvasRef.current,
            audio: false,
            disableGl: true, // PENTING: Matikan WebGL biar bisa di-snapshot
            videoBufferSize: 1024 * 1024, 
            onPlay: () => {
                setLoading(false);
                setError(null);
            }
          } as any);
        } catch (e) {
          console.error("JSMpeg Init Error:", e);
          setError("Gagal memuat player");
        }
      }
      
      const timeout = setTimeout(() => {
          if(loading) {
              if (!player || !player.source || !player.source.established) {
                  setError("Stream Offline / Koneksi Gagal");
                  setLoading(false);
              }
          }
      }, 5000);

      return () => {
        clearTimeout(timeout);
        if (player) {
            try { player.destroy(); } catch {}
        }
      };
    }
  }, [camera]);

  // 2. LOOP SNAPSHOT & SCAN
  useEffect(() => {
    const scanInterval = setInterval(async () => {
      if (error || loading) return;

      let imageBase64 = null;

      // Ambil gambar dari Webcam
      if (camera.type === "WEBCAM" && videoRef.current) {
        const v = videoRef.current;
        if (v.readyState === 4) {
            const c = document.createElement("canvas");
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            c.getContext("2d")?.drawImage(v, 0, 0);
            imageBase64 = c.toDataURL("image/jpeg", 0.5);
        }
      } 
      // Ambil gambar dari RTSP (JSMpeg)
      else if (camera.type === "RTSP" && canvasRef.current) {
        try {
            imageBase64 = canvasRef.current.toDataURL("image/jpeg", 0.5);
        } catch (e) {
            console.warn("Gagal snapshot canvas RTSP");
        }
      }

      // KIRIM KE API
      if (imageBase64) {
        try {
          const res = await fetch("http://localhost:5005/api/scan", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image: imageBase64, cameraId: camera.id }),
          });
          const data = await res.json();
          
          if (data.success) {
            setDetections(data.detections);

            // --- ALERT LOGIC ---
            if (data.shouldAlert) {
                setIsAlerting(true);

                // --- VOICE ALERT UPDATE ---
                const violations = data.detections.filter((d: any) => !d.is_compliant);
                const now = Date.now();
                
                if (now - lastSpeakTime.current > SPEAK_COOLDOWN) {
                    const allMissing = violations.flatMap((v: any) => v.missing);
                    const uniqueMissing: any = [...new Set(allMissing)];
                    const missingText = formatMissingList(uniqueMissing);

                    if (missingText) {
                      const text = `Peringatan! Mohon gunakan ${missingText} dengan benar.`;
                      await speakIndo(text, { rate: 0.95, pitch: 1.2 });
                      lastSpeakTime.current = now;
                    }
                }
            } else {
                setIsAlerting(false);
            }
          }
        } catch (e) { console.error("Scan API Error:", e); }
      }
    }, 1000); 

    return () => clearInterval(scanInterval);
  }, [camera, error, loading]);

  // Helper Scaling
  const getScale = () => {
     if (camera.type === "RTSP" && canvasRef.current) {
         const videoWidth = canvasRef.current.width;
         const videoHeight = canvasRef.current.height;
         const displayWidth = canvasRef.current.clientWidth;
         const displayHeight = canvasRef.current.clientHeight;
         return { x: displayWidth / videoWidth, y: displayHeight / videoHeight };
     }
     if (camera.type === "WEBCAM" && videoRef.current) {
         const videoWidth = videoRef.current.videoWidth;
         const videoHeight = videoRef.current.videoHeight;
         const displayWidth = videoRef.current.clientWidth;
         const displayHeight = videoRef.current.clientHeight;
         
         const videoRatio = videoWidth / videoHeight;
         const displayRatio = displayWidth / displayHeight;
         
         let finalWidth, finalHeight;
         if (displayRatio > videoRatio) {
             finalHeight = displayHeight;
             finalWidth = finalHeight * videoRatio;
         } else {
             finalWidth = displayWidth;
             finalHeight = finalWidth / videoRatio;
         }
         
         const offsetX = (displayWidth - finalWidth) / 2;
         const offsetY = (displayHeight - finalHeight) / 2;

         return { 
             x: finalWidth / videoWidth, 
             y: finalHeight / videoHeight,
             offsetX, 
             offsetY
         };
     }
     return { x: 1, y: 1, offsetX: 0, offsetY: 0 };
  }

  // --- RENDER ---
  return (
    <div 
        ref={containerRef} 
        className={`relative w-full aspect-video bg-black overflow-hidden rounded-lg group transition-all duration-300 ${
            isAlerting ? "border-4 border-red-600 shadow-[0_0_20px_rgba(220,38,38,0.7)]" : "border border-gray-800"
        }`}
    >
      
      {/* LAYER VIDEO */}
      {camera.type === "WEBCAM" ? (
        <video 
            ref={videoRef} 
            autoPlay 
            playsInline 
            muted 
            className={`w-full h-full object-contain transform scale-x-[-1] ${loading || error ? 'hidden' : 'block'}`} 
        />
      ) : (
        <canvas 
            ref={canvasRef} 
            className={`w-full h-full object-contain ${loading || error ? 'hidden' : 'block'}`} 
        />
      )}

      {/* LAYER ERROR */}
      {(loading || error) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-400 bg-gray-900/90 z-20">
            {loading && !error ? (
                <>
                    <Loader2 className="w-10 h-10 animate-spin text-blue-500 mb-2" />
                    <p>Menghubungkan ke kamera...</p>
                </>
            ) : (
                <>
                    <VideoOff className="w-10 h-10 text-red-500 mb-2" />
                    <p className="text-red-400 font-bold">{error}</p>
                </>
            )}
        </div>
      )}

      {/* LAYER DETEKSI */}
      {!loading && !error && detections.map((d, idx) => {
        const [x1, y1, x2, y2] = d.box;
        const scale = getScale();
        const sx1 = (x1 * scale.x) + (scale.offsetX || 0);
        const sy1 = (y1 * scale.y) + (scale.offsetY || 0);
        const width = (x2 - x1) * scale.x;
        const height = (y2 - y1) * scale.y;

        return (
            <div
                key={idx}
                style={{
                    position: "absolute",
                    left: sx1, 
                    top: sy1, 
                    width: width, 
                    height: height,
                    border: d.is_compliant ? "3px solid #4ade80" : "3px solid #ef4444",
                    boxShadow: "0 0 5px rgba(0,0,0,0.5)",
                    zIndex: 10,
                    pointerEvents: "none"
                }}
            >
                {!d.is_compliant && (
                    <div className="absolute -top-8 left-0 bg-red-600 text-white text-xs font-bold px-2 py-1 rounded shadow-lg whitespace-nowrap flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    MISSING: {formatMissingList(d.missing)}
                  </div>
                )}
            </div>
        )
      })}
    </div>
  );
}
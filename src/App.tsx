import { useState, useRef, useEffect } from 'react';
import { Upload, Search, RefreshCw, Copy, Check, Link, Image as ImageIcon } from 'lucide-react';
import { GoogleGenAI } from '@google/genai';
import { motion, AnimatePresence } from 'motion/react';

// Initialize the Gemini AI client
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

interface GifAnalysisResult {
  best_search_query: string;
  alternative_queries: string[];
  confidence: string;
}

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<GifAnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  const [gifs, setGifs] = useState<any[]>([]);
  const [loadingGifs, setLoadingGifs] = useState<boolean>(false);
  
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedKeyword, setCopiedKeyword] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 2500);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    if (!selectedFile.type.startsWith('image/')) {
      setError('Please upload a valid image file.');
      return;
    }

    setFile(selectedFile);
    setPreviewUrl(URL.createObjectURL(selectedFile));
    setResult(null);
    setGifs([]);
    setError(null);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const droppedFile = e.dataTransfer.files?.[0];
    
    if (!droppedFile) return;
    if (!droppedFile.type.startsWith('image/')) {
      setError('Please upload a valid image file.');
      return;
    }

    setFile(droppedFile);
    setPreviewUrl(URL.createObjectURL(droppedFile));
    setResult(null);
    setGifs([]);
    setError(null);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const fileToGenerativePart = async (file: File): Promise<{ inlineData: { data: string, mimeType: string } }> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = (reader.result as string).split(',')[1];
        resolve({
          inlineData: {
            data: base64String,
            mimeType: file.type,
          },
        });
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const fetchGifs = async (query: string) => {
    const apiKey = process.env.GIPHY_API_KEY;
    if (!apiKey) return;

    setLoadingGifs(true);
    try {
      const res = await fetch(`https://api.giphy.com/v1/gifs/search?api_key=${apiKey}&q=${encodeURIComponent(query)}&limit=15`);
      const data = await res.json();
      setGifs(data.data || []);
    } catch {
      // Failing silently to keep UI clean
    } finally {
      setLoadingGifs(false);
    }
  };

  const analyzeImage = async () => {
    if (!file) {
      setError('Please select an image first.');
      return;
    }

    setLoading(true);
    setError(null);
    setGifs([]);
    
    try {
      const imagePart = await fileToGenerativePart(file);
      
      const prompt = `
You are NOT describing images.
You are acting as a GIF retrieval system.
Task:
Given an image, extract the MOST LIKELY exact or near-exact GIF identity by producing search queries that would retrieve it from GIPHY or Tenor.
Rules:
* Do NOT describe the image in full sentences.
* Do NOT guess creatively.
* Only output search terms used to FIND the GIF.
* Prioritize exact meme phrases, reaction keywords, and character names.
* If uncertain, output multiple ranked search queries.
* Think like a user typing into a GIF search bar.
Respond ONLY with a valid JSON object matching this schema. NO markdown backticks or extra text:
{
"best_search_query": "",
"alternative_queries": ["", "", ""],
"confidence": "low/medium/high"
}`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-pro',
        contents: [prompt, imagePart],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.2, 
        }
      });

      const responseText = response.text;
      if (!responseText) throw new Error('Received empty response from the AI.');
      
      const parsedResult = JSON.parse(responseText.replace(/```json/g, '').replace(/```/g, '')) as GifAnalysisResult;
      setResult(parsedResult);
      fetchGifs(parsedResult.best_search_query);
      
    } catch (err: any) {
      setError(err?.message || 'Analyzation failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const resetAll = () => {
    setFile(null);
    setPreviewUrl(null);
    setResult(null);
    setGifs([]);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const copyKeyword = (text: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(text);
    setCopiedKeyword(text);
    setTimeout(() => setCopiedKeyword(null), 2000);
  };

  const copyGifLink = (url: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(url);
    setToastMessage('Link copied to clipboard');
  };

  return (
    <div className="min-h-screen bg-white text-[#1A1B1F] font-sans selection:bg-[#F0F5FF]">
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-safe left-1/2 -translate-x-1/2 z-50 mb-6 bg-[#0052FF] text-white px-5 py-3 rounded-full text-sm font-medium shadow-lg flex items-center gap-2"
          >
            <Check className="w-4 h-4" />
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Glassmorphism Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-[#F0F5FF] px-6 pt-safe pb-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#0052FF]/10 flex items-center justify-center">
            <Search className="w-5 h-5 text-[#0052FF]" />
          </div>
          <span className="font-bold text-[19px] tracking-tight text-[#0052FF]">GIFinder</span>
        </div>
        <button 
          onClick={resetAll}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#0052FF]/60 hover:text-[#0052FF] hover:bg-[#F0F5FF] rounded-xl transition-colors focus:outline-none"
        >
          <RefreshCw className="w-5 h-5" />
        </button>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-10 md:py-16 pb-safe">
        
        {/* Header Text */}
        <div className="text-center mb-10 max-w-xl mx-auto">
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight mb-3">Reverse Image Search for GIFs</h1>
          <p className="text-gray-500 text-[15px]">Upload a screenshot of a meme or GIF, and we'll extract the exact keywords to find it on GIPHY.</p>
        </div>

        {/* Upload Area */}
        <div 
          onClick={() => !file && fileInputRef.current?.click()}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          className={["relative w-full overflow-hidden border-2 border-dashed rounded-2xl transition-all duration-300 flex flex-col items-center justify-center", previewUrl ? "border-transparent bg-[#F0F5FF] h-[280px] md:h-[400px]" : "border-[#0052FF]/20 bg-[#F0F5FF]/50 hover:border-[#0052FF]/40 hover:bg-[#F0F5FF] h-[220px] cursor-pointer"].join(" ")}
        >
          <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept="image/*" />
          
          <AnimatePresence>
            {previewUrl ? (
              <motion.div 
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="relative w-full h-full p-4 flex flex-col items-center group"
              >
                <div className="relative w-full h-full rounded-xl overflow-hidden shadow-sm bg-white border border-[#F0F5FF]">
                  <img src={previewUrl} className="w-full h-full object-contain" alt="preview" />
                  
                  {loading && (
                    <div className="absolute inset-0 bg-white/50 backdrop-blur-sm flex items-center justify-center">
                      <div className="shimmer-effect w-[120px] h-2 rounded-full overflow-hidden"></div>
                    </div>
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center gap-3 text-[#0052FF]/60">
                <div className="w-12 h-12 rounded-full border border-[#0052FF]/20 flex items-center justify-center bg-white shadow-sm text-[#0052FF]">
                  <ImageIcon className="w-5 h-5" />
                </div>
                <div className="text-center">
                  <p className="font-medium text-[#1A1B1F] text-sm">Click or drag image here</p>
                  <p className="text-xs mt-1">Supports JPG, PNG</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Action Button */}
        {error && <div className="mt-4 text-sm text-red-500 text-center font-medium bg-red-50 p-3 rounded-lg border border-red-100">{error}</div>}
        
        <div className="mt-8 flex justify-center">
          <button 
            onClick={file && !loading ? analyzeImage : () => fileInputRef.current?.click()}
            disabled={loading}
            className={["px-8 py-3.5 min-h-[44px] rounded-xl font-medium tracking-wide flex items-center gap-2 transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#0052FF]", loading || !file ? "bg-[#F0F5FF] text-[#0052FF]/40" + (!file ? " hover:bg-[#E5EEFF] hover:text-[#0052FF]" : "") : "bg-[#0052FF] text-white hover:bg-blue-700 hover:shadow-md"].join(" ")}
          >
            {loading ? (
              <span className="shimmer-effect w-4 h-4 rounded-full mr-1 opacity-50"></span>
            ) : file ? (
              <Search className="w-4 h-4" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            {loading ? 'Analyzing...' : file ? 'Find this GIF' : 'Upload Image'}
          </button>
        </div>

        {/* Results Section */}
        {result && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mt-16 border-t border-[#F0F5FF] pt-12">
            
            <div className="text-center mb-8">
               <p className="text-[11px] font-bold text-[#0052FF]/60 uppercase tracking-widest mb-2">Best Match</p>
               <button 
                 onClick={(e) => copyKeyword(result.best_search_query, e)}
                 className="group inline-flex items-center gap-3 bg-[#F0F5FF]/50 border border-[#F0F5FF] px-6 py-3 min-h-[44px] rounded-full hover:bg-[#F0F5FF] hover:border-[#0052FF]/30 hover:shadow-sm transition-all focus:outline-none"
               >
                 <span className="text-xl md:text-2xl font-semibold text-[#0052FF]">{result.best_search_query}</span>
                 <div className="text-[#0052FF]/40 group-hover:text-[#0052FF] transition-colors">
                   {copiedKeyword === result.best_search_query ? <Check className="w-5 h-5 text-[#0052FF]" /> : <Copy className="w-5 h-5" />}
                 </div>
               </button>
            </div>

            {/* Alternative tags */}
            {result.alternative_queries.length > 0 && (
              <div className="flex flex-wrap justify-center gap-2 mb-12">
                 {result.alternative_queries.map((q, i) => (
                   <button 
                     key={i} 
                     onClick={(e) => copyKeyword(q, e)}
                     className="px-4 py-2 min-h-[44px] rounded-full border border-[#E5EEFF] text-sm text-[#1A1B1F]/70 hover:text-[#0052FF] hover:bg-[#F0F5FF] transition-colors flex items-center gap-1.5 focus:outline-none"
                   >
                     {q}
                     {copiedKeyword === q && <Check className="w-3 h-3 text-[#0052FF]" />}
                   </button>
                 ))}
              </div>
            )}

            {/* GIPHY Masonry Grid */}
            <div className="mt-10">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-sm font-semibold tracking-wide text-[#1A1B1F]">RESULTS</h3>
                <span className="text-[10px] font-bold text-[#1A1B1F]/30 tracking-widest uppercase items-center flex gap-1">
                  POWERED BY GIPHY
                </span>
              </div>

              {loadingGifs ? (
                <div className="columns-2 md:columns-3 gap-4 space-y-4">
                   {[...Array(6)].map((_, i) => (
                     <div key={i} className="shimmer-effect w-full rounded-xl" style={{ height: Math.floor(Math.random() * 100 + 150) + 'px' }}></div>
                   ))}
                </div>
              ) : gifs.length > 0 ? (
                <div className="columns-2 md:columns-3 gap-4 space-y-4">
                  {gifs.map(gif => (
                    <div 
                      key={gif.id} 
                      className="relative group break-inside-avoid shadow-sm border border-[#F0F5FF] rounded-xl overflow-hidden bg-white"
                    >
                      <img src={gif.images.fixed_width.url} className="w-full object-cover bg-[#F0F5FF]" alt={gif.title} loading="lazy" />
                      
                      {/* Hover Overlay */}
                      <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                        <p className="text-white text-xs font-medium truncate mb-2">{gif.title || "Untitled"}</p>
                        <button 
                          onClick={(e) => copyGifLink(gif.url, e)}
                          className="w-full bg-[#0052FF] text-white min-h-[44px] py-2 rounded-lg flex items-center justify-center gap-2 text-xs font-semibold hover:bg-blue-700 transition-colors focus:outline-none"
                        >
                          <Link className="w-3 h-3" /> Copy Link
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-20 text-[15px] text-[#1A1B1F]/50">
                  {process.env.GIPHY_API_KEY ? "No matches found. Try another screenshot." : "Provide a GIPHY_API_KEY in the environment to see live results."}
                </div>
              )}
            </div>

          </motion.div>
        )}
      </main>
    </div>
  );
}

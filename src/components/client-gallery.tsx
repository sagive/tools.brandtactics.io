"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Plus, Download, Trash2, ImageIcon, Loader2, Maximize2, X, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Asset {
  id: string;
  client_id: string;
  storage_path: string;
  file_name: string;
  file_type: string;
  created_at: string;
}

export default function ClientGallery({ clientId }: { clientId: string }) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<Asset | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    fetchAssets();
  }, [clientId]);

  async function fetchAssets() {
    setIsLoading(true);
    const { data, error } = await supabase
      .from("client_assets")
      .select("*")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false });
    
    if (error) {
      console.error("Error fetching assets:", error);
    } else {
      setAssets(data || []);
    }
    setIsLoading(false);
  }

  const convertFileToWebp = (file: File, quality = 0.85): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          let width = img.width;
          let height = img.height;
          const maxDim = 1920;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            URL.revokeObjectURL(objectUrl);
            reject(new Error("Failed to initialize canvas"));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob(
            (blob) => {
              URL.revokeObjectURL(objectUrl);
              if (blob) resolve(blob);
              else reject(new Error("Failed to convert image to WebP"));
            },
            "image/webp",
            quality
          );
        } catch (err) {
          URL.revokeObjectURL(objectUrl);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Failed to load image"));
      };
      img.src = objectUrl;
    });
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error("Please upload an image file");
      return;
    }

    setIsUploading(true);
    const baseName = file.name.replace(/\.[^/.]+$/, "");
    const webpFileName = `${baseName}.webp`;

    try {
      // 1. Convert to WebP
      const webpBlob = await convertFileToWebp(file, 0.85);

      // 2. Upload to /api/media/upload (persisted in MySQL)
      const formData = new FormData();
      formData.append("file", webpBlob, webpFileName);
      formData.append("clientId", clientId);

      const uploadRes = await fetch("/api/media/upload", {
        method: "POST",
        body: formData,
      });
      const uploadJson = await uploadRes.json();
      if (!uploadRes.ok || !uploadJson?.url) {
        throw new Error(uploadJson?.error || "Failed to upload image");
      }

      // 3. Save to Database
      const { error: dbError } = await supabase
        .from("client_assets")
        .insert([{
          client_id: clientId,
          storage_path: uploadJson.url,
          file_name: webpFileName,
          file_type: "image/webp"
        }]);

      if (dbError) throw dbError;

      toast.success("Image uploaded as WebP successfully");
      fetchAssets();
    } catch (error: any) {
      toast.error("Upload failed: " + (error?.message || "Unknown error"));
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  const handleDelete = async (asset: Asset) => {
    try {
      const { error: dbError } = await supabase
        .from("client_assets")
        .delete()
        .eq("id", asset.id);

      if (dbError) throw dbError;

      toast.success("Image deleted");
      fetchAssets();
      if (selectedImage?.id === asset.id) setSelectedImage(null);
    } catch (error: any) {
      toast.error("Delete failed: " + (error?.message || "Unknown error"));
    }
  };

  const getPublicUrl = (path: string) => {
    if (!path) return "";
    if (/^https?:\/\//i.test(path) || path.startsWith("/")) return path;
    const { data } = supabase.storage.from("client-assets").getPublicUrl(path);
    return data.publicUrl;
  };

  const handleDownload = (asset: Asset) => {
    const url = getPublicUrl(asset.storage_path);
    window.open(url, '_blank');
  };

  return (
    <Card className="border-gray-200 shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-bold uppercase tracking-wider text-gray-900 border-none">
          Gallery
        </CardTitle>
        <div className="relative">
          <input
            type="file"
            id="gallery-upload"
            className="hidden"
            accept="image/*"
            onChange={handleUpload}
            disabled={isUploading}
          />
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => document.getElementById('gallery-upload')?.click()}
            className="text-blue-600 hover:text-blue-700 hover:bg-blue-50 h-8 font-bold text-xs uppercase"
            disabled={isUploading}
          >
            {isUploading ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Plus className="w-4 h-4 mr-1" />}
            Add Image
          </Button>
        </div>
      </CardHeader>

      <CardContent>      <div className={cn(
        "rounded-lg border border-gray-100 p-2 bg-gray-50/30",
        assets.length === 0 && "py-10 flex flex-col items-center justify-center border-dashed"
      )}>
        {isLoading ? (
          <div className="text-xs text-gray-400 py-4 w-full text-center">Loading gallery...</div>
        ) : assets.length === 0 ? (
          <>
            <ImageIcon className="w-8 h-8 mb-2 opacity-20" />
            <span className="text-xs font-medium text-gray-400">No images yet</span>
          </>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {assets.map((asset) => (
              <div key={asset.id} className="group relative aspect-square rounded-md overflow-hidden bg-white border border-gray-200/50 shadow-sm">
                <img 
                  src={getPublicUrl(asset.storage_path)} 
                  alt={asset.file_name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1">
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-white hover:bg-white/20" onClick={() => setSelectedImage(asset)}>
                    <Maximize2 className="w-4 h-4" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-white hover:bg-white/20" onClick={() => handleDownload(asset)}>
                    <ExternalLink className="w-4 h-4" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-red-400 hover:bg-red-400/20" onClick={() => handleDelete(asset)}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Lightbox / Zoom */}
      {selectedImage && mounted && createPortal(
        <div 
          className="fixed inset-0 z-[9999] bg-black/95 flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setSelectedImage(null)}
        >
          <Button 
            variant="ghost" 
            size="icon" 
            className="absolute top-6 right-6 text-white hover:bg-white/20 bg-black/20 backdrop-blur-sm rounded-full h-12 w-12 z-[10000]" 
            onClick={(e) => {
              e.stopPropagation();
              setSelectedImage(null);
            }}
          >
            <X className="w-8 h-8" />
          </Button>
          <img 
            src={getPublicUrl(selectedImage.storage_path)} 
            alt={selectedImage.file_name}
            className="max-w-[90vw] max-h-[90vh] object-contain shadow-2xl cursor-default"
            onClick={(e) => e.stopPropagation()}
          />
          <div className="absolute bottom-6 left-6 text-white font-medium text-sm bg-black/60 backdrop-blur-sm px-4 py-2 rounded-full border border-white/10">
            {selectedImage.file_name}
          </div>
        </div>,
        document.body
      )}
      </CardContent>
    </Card>
  );
}

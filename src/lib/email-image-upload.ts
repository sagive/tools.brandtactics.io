/**
 * Converts a base64 image data URL to a lightweight JPEG Blob using HTML5 Canvas.
 * JPEG is used instead of WebP for 100% compatibility across all email clients (Gmail, Outlook, Apple Mail).
 */
export async function convertBase64ToJpegBlob(base64DataUrl: string, quality: number = 0.85): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      let width = img.width;
      let height = img.height;

      // Max width/height 1400px for crisp, lightweight email rendering
      const maxDim = 1400;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Failed to get canvas context"));
        return;
      }

      // Draw white background for transparent PNGs
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error("Failed to convert image to JPEG"));
          }
        },
        "image/jpeg",
        quality
      );
    };
    img.onerror = () => reject(new Error("Failed to load base64 image"));
    img.src = base64DataUrl;
  });
}

/**
 * Finds all <img src="data:image/..."> in htmlContent, converts them to lightweight JPEG,
 * uploads them to /api/media/upload (persisted in MySQL), and replaces base64 URIs with
 * permanent public HTTPS URLs that render in all email clients and inside the app.
 */
export async function processAndUploadEmailImages(htmlContent: string, clientId: string = "general"): Promise<string> {
  if (!htmlContent || typeof htmlContent !== "string") return htmlContent || "";
  if (!htmlContent.includes("data:image/")) return htmlContent;

  const base64Regex = /<img[^>]*src=["'](data:image\/[^"']+)["'][^>]*>/gi;
  const matches = [...htmlContent.matchAll(base64Regex)];

  if (matches.length === 0) return htmlContent;

  let updatedHtml = htmlContent;

  for (const match of matches) {
    const fullImgTag = match[0];
    const base64Src = match[1];

    try {
      // 1. Convert to lightweight JPEG Blob
      const jpegBlob = await convertBase64ToJpegBlob(base64Src, 0.85);

      // 2. Upload to /api/media/upload
      const formData = new FormData();
      formData.append("file", jpegBlob, `email-${Date.now()}.jpg`);
      formData.append("clientId", clientId || "general");

      const res = await fetch("/api/media/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data?.url) {
        console.error("Failed to upload email image:", data?.error || res.statusText);
        continue;
      }

      // 3. Replace src in original img tag and ensure responsive email styling + 2px black border
      let newImgTag = fullImgTag.replace(base64Src, data.url);
      if (!/style=/i.test(newImgTag)) {
        newImgTag = newImgTag.replace(
          /<img\b/i,
          '<img style="max-width:100%;height:auto;border-radius:6px;border:2px solid #000000;display:block;"'
        );
      } else {
        newImgTag = newImgTag.replace(
          /style=(["'])([^"']*)\1/i,
          (_m, quote, existing) =>
            `style=${quote}${existing.replace(/;?\s*$/, ';')}border:2px solid #000000;${quote}`
        );
      }
      updatedHtml = updatedHtml.replace(fullImgTag, newImgTag);
    } catch (err) {
      console.error("Error processing email image:", err);
    }
  }

  return updatedHtml;
}

"use client";

import { useState, useEffect } from "react";
import { DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { LayoutGrid, Loader2, Code2, ListFilter } from "lucide-react";
import { cn } from "@/lib/utils";

export function BulkAddBacklinkDialog({ onBacklinksSaved }: { onBacklinksSaved?: () => void }) {
  const [isJsonMode, setIsJsonMode] = useState(false);
  const [urlsText, setUrlsText] = useState("");
  const [jsonText, setJsonText] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [rank, setRank] = useState(0);
  const [language, setLanguage] = useState("english");
  const [isSaving, setIsSaving] = useState(false);
  const [categories, setCategories] = useState<any[]>([]);

  useEffect(() => {
    fetchCategories();
  }, []);

  async function fetchCategories() {
    const { data } = await supabase.from('backlink_categories').select('*').order('rank');
    if (data) {
      setCategories(data);
      if (data.length > 0) setCategoryId(data[0].id);
    }
  }

  const extractNameFromUrl = (url: string) => {
    try {
      const normalizedUrl = url.trim().startsWith('http') ? url.trim() : `https://${url.trim()}`;
      const hostname = new URL(normalizedUrl).hostname;
      const part = hostname.replace(/^www\./, '').split('.')[0];
      if (part) return part.charAt(0).toUpperCase() + part.slice(1);
      return url.trim();
    } catch (err) {
      return url.trim();
    }
  };

  const handleSave = async () => {
    if (!categoryId) {
      toast.error("Please select a category");
      return;
    }

    let payloads: any[] = [];

    if (isJsonMode) {
      const trimmedJson = jsonText.trim();
      if (!trimmedJson) {
        toast.error("Please enter a JSON array");
        return;
      }

      let parsed: any;
      try {
        parsed = JSON.parse(trimmedJson);
      } catch (err: any) {
        toast.error("Invalid JSON syntax: " + err.message);
        return;
      }

      if (!Array.isArray(parsed)) {
        toast.error("JSON must be an array of objects: [ { \"name\": \"...\", \"url\": \"...\" } ]");
        return;
      }

      if (parsed.length === 0) {
        toast.error("JSON array is empty");
        return;
      }

      for (let i = 0; i < parsed.length; i++) {
        const item = parsed[i];
        if (!item || typeof item !== "object") {
          toast.error(`Item #${i + 1} is not a valid object`);
          return;
        }

        const itemName = item.name ? String(item.name).trim() : "";
        const itemUrl = item.url ? String(item.url).trim() : "";

        if (!itemName) {
          toast.error(`Item #${i + 1} is missing required 'name'`);
          return;
        }

        if (!itemUrl) {
          toast.error(`Item #${i + 1} ("${itemName}") is missing required 'url'`);
          return;
        }

        const finalUrl = itemUrl.startsWith("http") ? itemUrl : `https://${itemUrl}`;
        const itemDesc = item.Desc || item.desc || item.description || "";

        payloads.push({
          website_name: itemName,
          url: finalUrl,
          category_id: item.category_id || categoryId,
          rank: item.rank !== undefined && item.rank !== null ? (parseInt(item.rank) || 0) : rank,
          language: item.language || language,
          description: typeof itemDesc === "string" && itemDesc.trim() ? itemDesc.trim() : null,
        });
      }
    } else {
      const lines = urlsText.split(/[\n,]+/).map(l => l.trim()).filter(l => l.length > 3);
      
      if (lines.length === 0) {
        toast.error("Please enter at least one valid URL");
        return;
      }

      payloads = lines.map(url => {
        const finalUrl = url.startsWith('http') ? url : `https://${url}`;
        const websiteName = extractNameFromUrl(finalUrl);
        
        return {
          website_name: websiteName,
          url: finalUrl,
          category_id: categoryId,
          rank: rank,
          language: language,
          description: null
        };
      });
    }

    setIsSaving(true);
    try {
      const { error } = await supabase.from('backlinks').insert(payloads);

      if (error) throw error;

      toast.success(`Successfully added ${payloads.length} backlinks`);
      onBacklinksSaved?.();
      
      // Clear fields
      setUrlsText("");
      setJsonText("");
      
      // Close dialog
      const closeButton = document.querySelector('[data-slot="dialog-close"]') as HTMLButtonElement;
      if (closeButton) closeButton.click();
    } catch (err: any) {
      toast.error(err.message || "Failed to bulk add backlinks");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <DialogContent className="sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>Bulk Add Backlink Sources</DialogTitle>
      </DialogHeader>
      <div className="space-y-6 py-4">
        {/* Input Toggle & Textarea */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="flex items-center gap-2 text-xs font-semibold text-gray-700">
              {isJsonMode ? "JSON Array" : "Website URLs"}
              <span className="text-[10px] text-gray-400 font-normal uppercase">
                {isJsonMode ? "NAME & URL REQUIRED" : "ONE PER LINE OR COMMA SEPARATED"}
              </span>
            </Label>
            
            {/* Toggle Mode Button */}
            <div className="inline-flex items-center p-0.5 bg-gray-100 rounded-lg border border-gray-200 text-xs">
              <button
                type="button"
                onClick={() => setIsJsonMode(false)}
                className={cn(
                  "px-2.5 py-1 rounded-md transition-all font-medium flex items-center gap-1.5",
                  !isJsonMode
                    ? "bg-white text-blue-700 shadow-xs font-semibold"
                    : "text-gray-600 hover:text-gray-900"
                )}
              >
                <ListFilter className="w-3.5 h-3.5" />
                URLs
              </button>
              <button
                type="button"
                onClick={() => setIsJsonMode(true)}
                className={cn(
                  "px-2.5 py-1 rounded-md transition-all font-medium flex items-center gap-1.5",
                  isJsonMode
                    ? "bg-white text-blue-700 shadow-xs font-semibold"
                    : "text-gray-600 hover:text-gray-900"
                )}
              >
                <Code2 className="w-3.5 h-3.5" />
                JSON
              </button>
            </div>
          </div>

          {isJsonMode ? (
            <Textarea 
              value={jsonText} 
              onChange={(e) => setJsonText(e.target.value)} 
              placeholder={`[\n  {\n    "name": "start.me",\n    "url": "https://start.me",\n    "Desc": "Closest overall alternative — clean visual start pages with widgets."\n  }\n]`}
              className="h-48 font-mono text-xs leading-relaxed"
            />
          ) : (
            <Textarea 
              value={urlsText} 
              onChange={(e) => setUrlsText(e.target.value)} 
              placeholder="https://clutch.co&#10;https://www.g2.com&#10;trustpilot.com"
              className="h-48 font-mono text-sm leading-relaxed"
            />
          )}
        </div>

        {/* 3-in-a-row Controls: Category, Rank, Language */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-2">
            <Label className="text-xs font-semibold text-gray-700">Category</Label>
            {categories.length > 0 ? (
              <Select value={categoryId} onValueChange={(val) => setCategoryId(val || "")}>
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {categories.find(c => c.id === categoryId)?.name || "Select category"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <div className="h-10 w-full bg-gray-50 animate-pulse rounded-md border border-gray-200" />
            )}
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-semibold text-gray-700">Rank</Label>
            <Select value={rank.toString()} onValueChange={(val) => setRank(parseInt(val || "0"))}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Rank" />
              </SelectTrigger>
              <SelectContent>
                {[...Array(11)].map((_, i) => (
                  <SelectItem key={i} value={i.toString()}>
                    {i}
                  </SelectItem>
                )).reverse()}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-semibold text-gray-700">Language</Label>
            <Select value={language} onValueChange={(val) => setLanguage(val || "english")}>
              <SelectTrigger className="w-full">
                <SelectValue>
                  {language === "hebrew" ? "Hebrew 🇮🇱" : "English 🇺🇸"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="english">English 🇺🇸</SelectItem>
                <SelectItem value="hebrew">Hebrew 🇮🇱</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Pro Tip info banner */}
        <div className="bg-blue-50 border border-blue-100 p-3.5 rounded-lg">
          {isJsonMode ? (
            <p className="text-[11px] text-blue-700 leading-relaxed font-medium">
              💡 <strong>JSON Format:</strong> Supply an array of items with required <code>name</code> and <code>url</code>, and optional <code>Desc</code> (or description). The selected Category, Rank, and Language will be applied to each item automatically unless defined within the item.
            </p>
          ) : (
            <p className="text-[11px] text-blue-700 leading-relaxed font-medium">
              💡 <strong>Pro Tip:</strong> We'll automatically identify the website names from your URLs and capitalize them while inserting. You can always edit individual names later in the lobby.
            </p>
          )}
        </div>
      </div>
      <div className="flex justify-end gap-3 pt-2">
        <DialogClose>
          <Button variant="outline">Cancel</Button>
        </DialogClose>
        <Button onClick={handleSave} disabled={isSaving} className="bg-blue-600 hover:bg-blue-700 gap-2 min-w-[140px]">
          {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <LayoutGrid className="w-4 h-4" />}
          {isSaving ? "Inserting..." : "Bulk Insert"}
        </Button>
      </div>
    </DialogContent>
  );
}

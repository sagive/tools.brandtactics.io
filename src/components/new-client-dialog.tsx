"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Building2, Globe, DollarSign, User, Mail, Phone, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";

interface NewClientDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClientCreated?: (newClient: any) => void;
}

export function NewClientDialog({ open, onOpenChange, onClientCreated }: NewClientDialogProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  const [type, setType] = useState<string>("Client");
  const [monthlyFee, setMonthlyFee] = useState<string>("0");
  const [status, setStatus] = useState<string>("Active");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [description, setDescription] = useState("");

  const resetForm = () => {
    setName("");
    setWebsite("");
    setType("Client");
    setMonthlyFee("0");
    setStatus("Active");
    setContactName("");
    setContactEmail("");
    setContactPhone("");
    setDescription("");
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      resetForm();
    }
    onOpenChange(newOpen);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Please enter a client name.");
      return;
    }

    let formattedWebsite = website.trim();
    if (formattedWebsite && !/^https?:\/\//i.test(formattedWebsite)) {
      formattedWebsite = "https://" + formattedWebsite;
    }

    setIsSubmitting(true);

    try {
      const newClientId = crypto.randomUUID();
      const newClientRecord = {
        id: newClientId,
        name: trimmedName,
        website: formattedWebsite || null,
        type: type || "Client",
        monthly_fee: parseInt(monthlyFee) || 0,
        status: status || "Active",
        contact_name: contactName.trim() || null,
        contact_email: contactEmail.trim() || null,
        contact_phone: contactPhone.trim() || null,
        description: description.trim() || null,
      };

      const { data, error } = await supabase
        .from("clients")
        .insert([newClientRecord])
        .select()
        .single();

      if (error) {
        toast.error("Failed to create client: " + error.message);
        setIsSubmitting(false);
        return;
      }

      toast.success(`Client "${trimmedName}" created successfully!`);
      handleOpenChange(false);

      if (onClientCreated) {
        onClientCreated(data || newClientRecord);
      }

      router.push(`/clients/${newClientId}`);
    } catch (err: any) {
      toast.error("An unexpected error occurred: " + (err?.message || "Unknown error"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold flex items-center gap-2 text-gray-900">
            <Building2 className="w-5 h-5 text-blue-600" />
            Add New Client
          </DialogTitle>
          <p className="text-sm text-gray-500">
            Enter the details of the new client to add them to the system.
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {/* Client Name */}
          <div className="space-y-1.5">
            <Label htmlFor="client-name" className="text-xs font-semibold text-gray-700">
              Client Name <span className="text-red-500">*</span>
            </Label>
            <div className="relative">
              <Building2 className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <Input
                id="client-name"
                placeholder="e.g. Acme Corporation"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="pl-9"
                required
                autoFocus
              />
            </div>
          </div>

          {/* Website & Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="client-website" className="text-xs font-semibold text-gray-700">
                Website
              </Label>
              <div className="relative">
                <Globe className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                <Input
                  id="client-website"
                  placeholder="e.g. https://example.com"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="client-type" className="text-xs font-semibold text-gray-700">
                Type
              </Label>
              <Select value={type} onValueChange={(val) => setType(val || "Client")}>
                <SelectTrigger id="client-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Client">Client</SelectItem>
                  <SelectItem value="Our site">Our site</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Monthly Fee & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="client-fee" className="text-xs font-semibold text-gray-700">
                Monthly Retainer ($)
              </Label>
              <div className="relative">
                <DollarSign className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                <Input
                  id="client-fee"
                  type="number"
                  min="0"
                  step="50"
                  placeholder="0"
                  value={monthlyFee}
                  onChange={(e) => setMonthlyFee(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="client-status" className="text-xs font-semibold text-gray-700">
                Status
              </Label>
              <Select value={status} onValueChange={(val) => setStatus(val || "Active")}>
                <SelectTrigger id="client-status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Pending">Pending</SelectItem>
                  <SelectItem value="Inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Contact Details */}
          <div className="pt-2 border-t border-gray-100">
            <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
              Contact Details
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label htmlFor="client-contact-name" className="text-xs text-gray-600">
                  Contact Person
                </Label>
                <div className="relative">
                  <User className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
                  <Input
                    id="client-contact-name"
                    placeholder="Name"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="pl-8 text-xs h-9"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="client-contact-email" className="text-xs text-gray-600">
                  Email
                </Label>
                <div className="relative">
                  <Mail className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
                  <Input
                    id="client-contact-email"
                    type="email"
                    placeholder="email@domain.com"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="pl-8 text-xs h-9"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="client-contact-phone" className="text-xs text-gray-600">
                  Phone
                </Label>
                <div className="relative">
                  <Phone className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
                  <Input
                    id="client-contact-phone"
                    placeholder="Phone number"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="pl-8 text-xs h-9"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Description / Notes */}
          <div className="space-y-1.5">
            <Label htmlFor="client-notes" className="text-xs font-semibold text-gray-700">
              Description / Notes
            </Label>
            <Textarea
              id="client-notes"
              placeholder="Add any initial notes or client description..."
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <DialogFooter className="pt-3 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 mr-1.5" />
                  Create Client
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

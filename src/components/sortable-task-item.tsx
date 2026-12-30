"use client";

import { useState, useEffect } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Gauge, Calendar, Pencil, Trash2, Link2, Check, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { EditTaskDialog } from "@/components/edit-task-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { 
  Tooltip, 
  TooltipContent, 
  TooltipProvider, 
  TooltipTrigger 
} from "@/components/ui/tooltip";

function stripHtml(html: string) {
  if (!html) return "";
  // First, replace common block elements with spaces to avoid merging words
  let text = html.replace(/<(p|br|div|li|h[1-6])[^>]*>/gi, ' ');
  // Then remove all other tags
  text = text.replace(/<[^>]*>?/gm, '');
  // Decode common HTML entities
  text = text.replace(/&nbsp;/g, ' ')
             .replace(/&amp;/g, '&')
             .replace(/&lt;/g, '<')
             .replace(/&gt;/g, '>')
             .replace(/&quot;/g, '"');
  // Collapse multiple spaces
  return text.replace(/\s+/g, ' ').trim();
}

export function SortableTaskItem({ task, onDelete, onUpdate, autoOpenTaskId, hideClientBadge }: { task: any, onDelete?: () => void, onUpdate?: () => void, autoOpenTaskId?: string | null, hideClientBadge?: boolean }) {
  const [status, setStatus] = useState(task.status);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(autoOpenTaskId === task.id);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });

  useEffect(() => {
    setStatus(task.status);
  }, [task.status]);

  useEffect(() => {
    if (autoOpenTaskId === task.id) {
      setDialogOpen(true);
    }
  }, [autoOpenTaskId, task.id]);

  const handleDialogOpenChange = (open: boolean) => {
    setDialogOpen(open);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (open) {
        url.searchParams.set('task', task.id);
      } else {
        if (url.searchParams.get('task') === task.id) {
          url.searchParams.delete('task');
        }
      }
      window.history.replaceState({}, '', url.toString());
    }
  };

  const getTaskDirectUrl = () => {
    if (typeof window === 'undefined') return '';
    const origin = window.location.origin;
    if (task?.client_id) {
      return `${origin}/clients/${task.client_id}/tasks?task=${task.id}`;
    }
    return `${origin}/tasks?task=${task?.id || ''}`;
  };

  const handleCopyTaskLink = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const directUrl = getTaskDirectUrl();

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(directUrl).then(() => {
        setCopiedLink(true);
        toast.success("Task link copied to clipboard!");
        setTimeout(() => setCopiedLink(false), 2000);
      }).catch(() => fallbackCopy(directUrl));
    } else {
      fallbackCopy(directUrl);
    }
  };

  const fallbackCopy = (text: string) => {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopiedLink(true);
      toast.success("Task link copied to clipboard!");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  const handleStatusChange = async (val: string | null) => {
    if (!val || val === status) return;
    const prevStatus = status;
    setStatus(val);
    try {
      const { error } = await supabase.from('tasks').update({ status: val }).eq('id', task.id);
      if (error) throw error;
      toast.success(`Task status updated to ${val}`);
      onUpdate?.();
    } catch (error: any) {
      toast.error("Failed to update status");
      setStatus(prevStatus); // revert
    }
  };

  const handleDeleteClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();

    if (!confirmDelete) {
      // First click: activate confirmation
      setConfirmDelete(true);
      setTimeout(() => {
        setConfirmDelete(false);
      }, 3500);
      return;
    }

    // Second click: perform deletion
    setIsDeleting(true);
    try {
      const { error } = await supabase.from('tasks').delete().eq('id', task.id);
      if (error) throw error;
      onDelete?.();
      onUpdate?.();
      toast.success("Task deleted");
    } catch (error: any) {
      console.error("Failed to delete task:", error);
      const msg = typeof error === 'string' ? error : error?.message;
      toast.error(msg ? `Failed to delete task: ${msg}` : "Failed to delete task");
      setIsDeleting(false);
      setConfirmDelete(false);
    }
  };

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : "auto",
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} data-testid="task-row" data-task-id={task.id} data-id={task.id} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 px-1.5 py-1 sm:py-1.5 bg-white border-b hover:bg-slate-50 group">
      
      <div className="flex items-center flex-1 gap-1.5 sm:gap-2 min-w-0">
        {/* Grip Handle — moved to before the title */}
        <button {...attributes} {...listeners} className="cursor-grab text-gray-300 hover:text-gray-500 shrink-0 touch-none">
          <GripVertical className="w-5 h-5" />
        </button>

        {/* Task Description */}
        <Dialog open={dialogOpen} onOpenChange={handleDialogOpenChange}>
          <DialogTrigger className={cn(
            "flex-1 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 cursor-pointer min-w-0 bg-transparent border-0 p-0 mx-0 outline-none group/title",
            "text-left rtl:text-right"
          )}>
            {task.priority === 'High' && (
              <Badge 
                variant="outline" 
                data-testid="task-high-priority-badge" 
                className="text-[10px] font-bold px-1.5 py-0 rounded-full border-red-200 bg-red-50 text-red-600 hover:bg-red-100 transition-colors shrink-0 select-none uppercase tracking-wide inline-flex items-center gap-1"
              >
                High
              </Badge>
            )}
            <span data-testid="task-title" className="font-medium text-sm text-gray-900 truncate pr-2 block group-hover/title:text-blue-600 transition-colors">
              {stripHtml(task.description || task.title).substring(0, 75)}
              {stripHtml(task.description || task.title).length > 75 ? '...' : ''}
            </span>
          </DialogTrigger>
          {dialogOpen && <EditTaskDialog task={task} onTaskCreated={onUpdate} />}
        </Dialog>

        {/* Icons Area (Metadata + Actions) */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Metadata Area (Visible on tablets and up) */}
          <div className="hidden md:flex items-center text-[11px] sm:text-xs text-gray-500 gap-2">
            {/* Client Box — hidden inside client page, shown in global tasks */}
            {!hideClientBadge && (
              <Badge variant="outline" data-testid="task-client" className="text-[10px] text-blue-600 bg-blue-50 border-blue-200 uppercase tracking-wide truncate max-w-[120px] shrink-0 font-bold px-1.5 py-0">
                {task.client}
              </Badge>
            )}

            {/* Compact Actor Flow (Requester Icon -> Assignee Icon with Hover Tooltips) */}
            <div className="flex items-center gap-1 shrink-0">
              <TooltipProvider delay={150}>
                <Tooltip>
                  <TooltipTrigger>
                    <div
                      className="w-6 h-6 rounded-full bg-gray-100 text-gray-500 border border-gray-200/80 flex items-center justify-center cursor-default shrink-0"
                      title={`Requested by: ${task.requester || 'Client'}`}
                    >
                      <User className="w-3.5 h-3.5" />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    <p>Requested by: {task.requester || 'Client'}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
              
              <svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-gray-300 shrink-0"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
              
              <TooltipProvider delay={150}>
                <Tooltip>
                  <TooltipTrigger>
                    <div
                      className={cn(
                        "w-6 h-6 rounded-full border flex items-center justify-center cursor-default shrink-0 text-[10px] font-bold",
                        task.assignee && task.assignee !== "Unassigned"
                          ? "bg-blue-50 text-blue-700 border-blue-200"
                          : "bg-gray-50 text-gray-300 border-gray-200/80"
                      )}
                      title={`Assigned to: ${task.assignee || 'Unassigned'}`}
                    >
                      {task.assignee && task.assignee !== "Unassigned" ? (
                        task.assignee.charAt(0).toUpperCase()
                      ) : (
                        <User className="w-3.5 h-3.5" />
                      )}
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    <p>Assigned to: {task.assignee || 'Unassigned'}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>

            {/* Mini Task Badge (soft purple) right next to the users */}
            {task.is_mini_task && (
              <Badge 
                variant="outline" 
                data-testid="task-mini-badge" 
                className="text-[10px] font-bold px-1.5 py-0 rounded-full border-purple-200 bg-purple-50 text-purple-600 hover:bg-purple-100 transition-colors shrink-0 select-none"
              >
                Mini Task
              </Badge>
            )}

            <div className="hidden min-[1440px]:flex items-center">
              <TooltipProvider delay={300}>
                <Tooltip>
                  <TooltipTrigger>
                    <div className="flex items-center gap-1 cursor-default px-0.5">
                      <Calendar className="w-3.5 h-3.5 text-gray-400" />
                      <span className="font-medium text-gray-700">{task.due}</span>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    <p>Due Date</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>

            <TooltipProvider delay={300}>
              <Tooltip>
                <TooltipTrigger>
                  <div className="flex items-center px-1">
                    <div className={cn(
                      "w-2.5 h-2.5 rounded-sm shrink-0",
                      task.priority === 'High' ? 'bg-red-500' : 
                      task.priority === 'Medium' ? 'bg-green-500' : 
                      'bg-gray-400'
                    )} />
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top">
                  <p>Priority</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>

          {/* Status Dropdown */}
          <div className="w-[100px] shrink-0">
            <Select 
              value={status} 
              onValueChange={handleStatusChange}
            >
              <SelectTrigger data-testid="task-status" data-name="task_status" data-task-id={task.id} className={cn(
                "h-[30px] min-h-[30px] text-[10px] sm:text-xs font-medium px-2 leading-none border-0 focus:ring-0 shadow-none rounded-none w-full",
                status === 'Stuck' ? 'bg-red-50 text-red-700 hover:bg-red-100' :
                status === 'Working on it' ? 'bg-amber-100 text-black hover:bg-amber-200' :
                status === 'Review' ? 'bg-purple-50 text-purple-700 hover:bg-purple-100' :
                status === 'Update Ready' ? 'bg-cyan-50 text-cyan-700 hover:bg-cyan-100' :
                status === 'Completed' ? 'bg-green-50 text-green-700 hover:bg-green-100' :
                'bg-gray-100 text-gray-700 hover:bg-gray-200'
              )}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Working on it">Working on it</SelectItem>
                <SelectItem value="Review">Review</SelectItem>
                <SelectItem value="Update Ready">Update Ready</SelectItem>
                <SelectItem value="Stuck">Stuck</SelectItem>
                <SelectItem value="Completed">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Compact Action Icons (Link, Delete, Edit) */}
          <div className="flex items-center gap-0.5 shrink-0">
          {/* Copy Direct Link Button */}
          <TooltipProvider delay={200}>
            <Tooltip>
              <TooltipTrigger render={
                <button
                  type="button"
                  data-testid="task-copy-link-btn"
                  data-task-id={task.id}
                  onClick={handleCopyTaskLink}
                  className="cursor-pointer flex items-center justify-center border-0 p-0 outline-none w-6 h-6 rounded-full shrink-0 transition-all text-gray-400 hover:text-blue-600 hover:bg-blue-50 bg-transparent"
                  title={copiedLink ? "הקישור הועתק!" : "העתק קישור ישיר למשימה"}
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                </button>
              } />
              <TooltipContent side="top">
                <p>{copiedLink ? "הקישור הועתק ללוח!" : "העתק קישור ישיר למשימה"}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>

          {/* Delete Button with 2nd-click confirmation (to the left in LTR, to the right in RTL) */}
          <TooltipProvider delay={200}>
            <Tooltip>
              <TooltipTrigger render={
                <button
                  type="button"
                  data-testid="task-delete-btn"
                  data-task-id={task.id}
                  onClick={handleDeleteClick}
                  disabled={isDeleting}
                  className={cn(
                    "cursor-pointer flex items-center justify-center border-0 p-0 outline-none w-6 h-6 rounded-full shrink-0 transition-all",
                    confirmDelete 
                      ? "bg-red-500 text-white hover:bg-red-600 scale-105 shadow-xs" 
                      : "text-gray-400 hover:text-red-600 hover:bg-red-50 bg-transparent"
                  )}
                  title={confirmDelete ? "לחץ שוב לאישור מחיקה" : "מחק משימה"}
                >
                  <Trash2 className={cn("w-3.5 h-3.5", confirmDelete && "animate-pulse")} />
                </button>
              } />
              <TooltipContent side="top">
                <p>{confirmDelete ? "לחץ שוב לאישור מחיקה!" : "מחק משימה"}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>

          {/* Edit Button — far right */}
          {hideClientBadge ? (
            <button 
              type="button"
              data-testid="task-action-btn" 
              data-name="edit-task" 
              data-task-id={task.id} 
              onClick={() => handleDialogOpenChange(true)}
              className="focus:outline-none bg-transparent border-0 p-0 m-0"
            >
              <Badge variant="outline" className="text-[10px] text-gray-600 bg-gray-100 border-gray-200 uppercase tracking-wide shrink-0 font-bold px-2 h-[30px] cursor-pointer hover:bg-gray-200 transition-colors flex items-center gap-1 rounded-none">
                <Pencil className="w-3 h-3" />
                Edit
              </Badge>
            </button>
          ) : (
            <TooltipProvider delay={300}>
              <Tooltip>
                <TooltipTrigger render={
                  <button 
                    type="button"
                    data-testid="task-action-btn" 
                    data-name="edit-task" 
                    data-task-id={task.id} 
                    onClick={() => handleDialogOpenChange(true)}
                    className="text-gray-400 hover:text-blue-600 cursor-pointer flex items-center justify-center bg-transparent border-0 p-0 outline-none w-6 h-6 rounded-full hover:bg-gray-100 shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                } />
                <TooltipContent side="top">
                  <p>Edit</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          </div>
        </div>
      </div>

      {/* Right side actions removed - moved to the start */}

    </div>
  );
}

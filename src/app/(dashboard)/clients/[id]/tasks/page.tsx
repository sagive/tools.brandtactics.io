"use client";

import React, { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Plus, Trash2, Zap } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SortableTaskList } from "@/components/sortable-task-list";
import { EditTaskDialog } from "@/components/edit-task-dialog";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth-provider";
import { cn } from "@/lib/utils";

export default function ClientTasks({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  const [search, setSearch] = useState("");
  const [tasks, setTasks] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [showOnlyMyTasks, setShowOnlyMyTasks] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'open' | 'completed'>('open');
  const [miniTaskFilter, setMiniTaskFilter] = useState<'all' | 'mini'>('all');
  const { profile } = useAuth();

  const [autoOpenTaskId, setAutoOpenTaskId] = useState<string | null>(null);

  useEffect(() => {
    if (id) fetchTasks();
    
    // Check URL for direct task link ?task=ID
    const searchParams = new URLSearchParams(window.location.search);
    const taskId = searchParams.get('task');
    if (taskId) {
      setAutoOpenTaskId(taskId);
      Promise.resolve(
        supabase
          .from('tasks')
          .select('id, status')
          .eq('id', taskId)
          .single()
      ).then(({ data }: any) => {
        if (data?.status === 'Completed') {
          setStatusFilter('completed');
        }
      }).catch(() => {});
    }
    
    const handleRefresh = () => { if (id) fetchTasks(); };
    window.addEventListener("taskCreated", handleRefresh);

    const channel = supabase
      .channel(`client-tasks-realtime-${id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks', filter: `client_id=eq.${id}` },
        () => {
          if (id) fetchTasks();
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener("taskCreated", handleRefresh);
      supabase.removeChannel(channel);
    };
  }, [id, statusFilter]);

  const fetchTasks = async () => {
    setIsLoading(true);
    try {
      let query = supabase
        .from("tasks")
        .select(`*, clients(name)`)
        .eq("client_id", id);

      if (statusFilter === 'open') {
        query = query.neq('status', 'Completed');
      } else {
        query = query.eq('status', 'Completed');
      }

      const { data, error } = await query
        .order("position", { ascending: true })
        .order("created_at", { ascending: false });

      if (error) throw error;

      const formatted = data.map((t: any) => ({
        ...t,
        client: t.clients?.name || "Unknown Client",
        due: t.end_date ? new Date(t.end_date).toISOString().split('T')[0] : "No date"
      }));

      // High Priority tasks always appear at the top
      formatted.sort((a: any, b: any) => {
        const aHigh = a.priority === 'High' ? 1 : 0;
        const bHigh = b.priority === 'High' ? 1 : 0;
        return bHigh - aHigh;
      });
      setTasks(formatted);
    } catch (error: any) {
      toast.error(error.message || "Failed to load tasks");
    } finally {
      setIsLoading(false);
    }
  };

  const filteredTasks = tasks.filter(t => {
    const matchesSearch = (t.title || "").toLowerCase().includes(search.toLowerCase()) || 
                          (t.description || "").toLowerCase().includes(search.toLowerCase());
    const matchesAssignee =
      assigneeFilter === ""
        ? true
        : assigneeFilter === "__unassigned__"
          ? (!t.assignee || t.assignee === "Unassigned")
          : t.assignee === assigneeFilter;
    const matchesMyTasks = !showOnlyMyTasks || (
      (profile?.full_name && t.assignee === profile.full_name) || 
      (profile?.email && t.assignee === profile.email)
    );
    const matchesMiniTask = miniTaskFilter === 'all' || (miniTaskFilter === 'mini' && !!t.is_mini_task);
    return matchesSearch && matchesAssignee && matchesMyTasks && matchesMiniTask;
  });

  const orderedTasks = miniTaskFilter === 'mini'
    ? [...filteredTasks].sort((a, b) => {
        const aTime = a.created_at ? new Date(a.created_at).getTime() : 0;
        const bTime = b.created_at ? new Date(b.created_at).getTime() : 0;
        return aTime - bTime;
      })
    : filteredTasks;

  const myTasksCount = tasks.filter(t => (
    (profile?.full_name && t.assignee === profile.full_name) || 
    (profile?.email && t.assignee === profile.email)
  )).length;

  const miniTasksCount = tasks.filter(t => !!t.is_mini_task).length;
  const uniqueAssignees = Array.from(
    new Set(tasks.map(t => t.assignee).filter((a) => a && a !== "Unassigned"))
  ).sort();

  const pending = orderedTasks.filter(t => t.status === "Pending");
  const active = orderedTasks.filter(t => t.status === "Working on it" || t.status === "Review");
  const updateReady = orderedTasks.filter(t => t.status === "Update Ready");
  const stuck = orderedTasks.filter(t => t.status === "Stuck");
  const completed = orderedTasks.filter(t => t.status === "Completed");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="flex flex-1 items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-500" />
            <Input
              placeholder="Search tasks..."
              className="pl-9 bg-white"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-end">
          <Button 
            variant={showOnlyMyTasks ? "default" : "outline"}
            size="sm"
            onClick={() => setShowOnlyMyTasks(!showOnlyMyTasks)}
            className={cn(
              "h-10 px-4 font-semibold transition-all shrink-0 relative",
              showOnlyMyTasks ? "bg-blue-600 hover:bg-blue-700 text-white" : "bg-white text-gray-600 border-gray-200"
            )}
          >
            My Tasks
            {myTasksCount > 0 && (
              <span className={cn(
                "ml-2 px-1.5 py-0.5 rounded-full text-[10px] font-bold",
                showOnlyMyTasks ? "bg-blue-500 text-white" : "bg-blue-100 text-blue-600"
              )}>
                {myTasksCount}
              </span>
            )}
          </Button>

          {/* New Task — visible only on small screens when sidebar is hidden */}
          <Dialog>
            <DialogTrigger render={
              <Button className="h-10 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 shrink-0 xl:hidden">
                <Plus className="w-4 h-4 mr-2" /> New Task
              </Button>
            } />
            <EditTaskDialog defaultClientId={id} onTaskCreated={fetchTasks} />
          </Dialog>

          <select
            id="filter-assigned-user"
            aria-label="Filter by assigned user"
            data-testid="filter-assigned-user"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="w-[170px] h-10 rounded-lg border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 cursor-pointer"
          >
            <option value="">All users</option>
            <option value="__unassigned__">Unassigned</option>
            {uniqueAssignees.map(u => (
              <option key={u as string} value={u as string}>{u as string}</option>
            ))}
          </select>

          <div className="flex items-center bg-gray-100 p-1 rounded-lg border border-gray-200">
            <Button 
              variant="ghost" 
              size="sm"
              onClick={() => setStatusFilter('open')}
              className={cn(
                "h-8 px-3 text-xs font-bold transition-all rounded-md",
                statusFilter === 'open' ? "bg-white text-blue-600 shadow-sm" : "text-gray-500 hover:text-gray-700"
              )}
            >
              Open
            </Button>
            <Button 
              variant="ghost" 
              size="sm"
              onClick={() => setStatusFilter('completed')}
              className={cn(
                "h-8 px-3 text-xs font-bold transition-all rounded-md",
                statusFilter === 'completed' ? "bg-white text-blue-600 shadow-sm" : "text-gray-500 hover:text-gray-700"
              )}
            >
              Completed
            </Button>
          </div>

          {/* Mini Task Filter Toggle */}
          <Button
            variant={miniTaskFilter === 'mini' ? "default" : "outline"}
            size="sm"
            onClick={() => setMiniTaskFilter(prev => prev === 'all' ? 'mini' : 'all')}
            className={cn(
              "h-10 px-3 font-semibold transition-all border-gray-200",
              miniTaskFilter === 'mini' 
                ? "bg-purple-600 hover:bg-purple-700 text-white border-purple-600 shadow-xs" 
                : "bg-white text-gray-700 hover:text-purple-700 hover:bg-purple-50/50"
            )}
            title="Filter by Mini Tasks"
          >
            <span className={cn(
              "w-2 h-2 rounded-full mr-2",
              miniTaskFilter === 'mini' ? "bg-white" : "bg-purple-500"
            )} />
            Mini Tasks
            {miniTasksCount > 0 && (
              <span className={cn(
                "ml-2 px-1.5 py-0.5 rounded-full text-[10px] font-bold",
                miniTaskFilter === 'mini' ? "bg-purple-500 text-white" : "bg-purple-100 text-purple-700"
              )}>
                {miniTasksCount}
              </span>
            )}
          </Button>
        </div>
      </div>

      <div className="space-y-6">
        {isLoading ? (
          <div className="py-12 text-center text-gray-500">Loading tasks...</div>
        ) : (
          <>
            {statusFilter === 'open' ? (
              <>
                <SortableTaskList title="Pending" initialTasks={pending} onRefresh={fetchTasks} autoOpenTaskId={autoOpenTaskId} hideClientBadge />
                <SortableTaskList title="Working on it / Review" initialTasks={active} onRefresh={fetchTasks} autoOpenTaskId={autoOpenTaskId} hideClientBadge />
                <SortableTaskList title="Update Ready" initialTasks={updateReady} onRefresh={fetchTasks} autoOpenTaskId={autoOpenTaskId} hideClientBadge />
                <SortableTaskList title="Need Help / Stuck" initialTasks={stuck} onRefresh={fetchTasks} autoOpenTaskId={autoOpenTaskId} hideClientBadge />
              </>
            ) : (
              <SortableTaskList title="Completed" initialTasks={completed} onRefresh={fetchTasks} autoOpenTaskId={autoOpenTaskId} hideClientBadge />
            )}
            {filteredTasks.length === 0 && (
               <div className="text-center py-10 text-gray-500 bg-white border rounded-lg border-dashed">
                 No tasks found for this client.
               </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}


"use client";

import React, { useState, useEffect } from "react";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Plus, Trash2, Languages } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { SortableTaskList } from "@/components/sortable-task-list";
import { EditTaskDialog } from "@/components/edit-task-dialog";

export default function GlobalTasksPage() {
  const [search, setSearch] = useState("");
  const [tasks, setTasks] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [clientFilter, setClientFilter] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [showOnlyMyTasks, setShowOnlyMyTasks] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'open' | 'completed'>('open');
  const [miniTaskFilter, setMiniTaskFilter] = useState<'all' | 'mini'>('all');
  const [direction, setDirection] = useState<'ltr' | 'rtl'>('ltr');
  const [autoOpenTaskId, setAutoOpenTaskId] = useState<string | null>(null);
  const { profile, isLoading: isAuthLoading } = useAuth();
  const isAdmin = profile?.role === 'admin';

  useEffect(() => {
    // Check URL query for ?task=ID or ?taskId=ID
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const tid = sp.get('task') || sp.get('taskId');
      if (tid) {
        setAutoOpenTaskId(tid);
        // If task is completed, automatically switch filter to completed so it renders and opens
        Promise.resolve(
          supabase
            .from('tasks')
            .select('id, status')
            .eq('id', tid)
            .single()
        ).then(({ data }: any) => {
          if (data?.status === 'Completed') {
            setStatusFilter('completed');
          }
        }).catch(() => {});
      }
    }
  }, []);

  useEffect(() => {
    if (!isAuthLoading) {
      fetchTasks();
    }
  }, [isAuthLoading, profile?.id, statusFilter]);

  // Realtime subscription for fresh data
  useEffect(() => {
    const handleRefresh = () => {
      fetchTasks();
    };

    window.addEventListener("taskCreated", handleRefresh);

    // Realtime is no longer available (MySQL) - poll so remotely created tasks appear
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') fetchTasks(true);
    }, 30000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchTasks(true);
    };
    document.addEventListener('visibilitychange', onVisible);

    const channel = supabase
      .channel('tasks-global-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks' },
        () => {
          fetchTasks();
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener("taskCreated", handleRefresh);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(channel);
    };
  }, [statusFilter, profile?.id, isAdmin]);

  useEffect(() => {
    const saved = localStorage.getItem('tasks-direction');
    if (saved === 'rtl' || saved === 'ltr') {
      setDirection(saved);
    }

    const savedMyTasks = localStorage.getItem('tasks-show-my-tasks');
    if (savedMyTasks !== null) {
      setShowOnlyMyTasks(savedMyTasks === 'true');
    }
  }, []);

  const toggleDirection = () => {
    const newDir = direction === 'ltr' ? 'rtl' : 'ltr';
    setDirection(newDir);
    localStorage.setItem('tasks-direction', newDir);
  };

  const fetchTasks = async (silent: boolean | unknown = false) => {
    if (silent !== true) setIsLoading(true);
    try {
      let query = supabase
        .from("tasks")
        .select(`
          *,
          clients (
            name
          )
        `);
      
      if (statusFilter === 'open') {
        query = query.neq('status', 'Completed');
      } else {
        query = query.eq('status', 'Completed');
      }

      const { data, error } = await query.order("created_at", { ascending: false });
        
      if (error) throw error;
      
      let formatted = data.map((t: any) => ({
        ...t,
        client: t.clients?.name || "Unknown Client",
        client_id: t.client_id, // ensure client_id is kept for filtering
        due: t.end_date ? new Date(t.end_date).toISOString().split('T')[0] : "No date"
      }));

      // High Priority tasks always appear at the top
      formatted.sort((a: any, b: any) => {
        const aHigh = a.priority === 'High' ? 1 : 0;
        const bHigh = b.priority === 'High' ? 1 : 0;
        if (bHigh !== aHigh) return bHigh - aHigh;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
      
      if (profile && !isAdmin) {
        const allowed = profile.accessible_clients || [];
        if (!allowed.includes('all')) {
          formatted = formatted.filter((t: any) => allowed.includes(t.client_id));
        }
      }
      
      setTasks(formatted);
    } catch (error: any) {
      toast.error(error.message || "Failed to load tasks");
    } finally {
      setIsLoading(false);
    }
  };

  const filteredTasks = tasks.filter(t => {
    const matchesSearch = t.title?.toLowerCase().includes(search.toLowerCase()) || 
                          t.client?.toLowerCase().includes(search.toLowerCase());
    const matchesClient = clientFilter === "" || t.client === clientFilter;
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
    return matchesSearch && matchesClient && matchesAssignee && matchesMyTasks && matchesMiniTask;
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

  const uniqueClients = Array.from(new Set(tasks.map(t => t.client).filter(Boolean))).sort();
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
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">All Tasks</h1>
          <p className="text-gray-500 mt-1">Manage global tasks across all clients.</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-500" />
          <Input
            placeholder="Search tasks or clients..."
            className="pl-9 bg-white"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-end">
          <Button 
            variant={showOnlyMyTasks ? "default" : "outline"}
            size="sm"
            onClick={() => {
              const newVal = !showOnlyMyTasks;
              setShowOnlyMyTasks(newVal);
              localStorage.setItem('tasks-show-my-tasks', String(newVal));
            }}
            className={cn(
              "h-10 px-4 font-semibold transition-all relative",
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

          <Button 
            variant="outline"
            size="sm"
            onClick={toggleDirection}
            className="h-10 px-3 bg-white text-gray-600 border-gray-200"
          >
            <Languages className={cn("w-4 h-4", direction === 'rtl' && "text-blue-600")} />
            <span className="ml-2 text-[10px] font-bold uppercase">{direction}</span>
          </Button>

          <Select value={clientFilter} onValueChange={(val) => setClientFilter(val || "")}>
            <SelectTrigger className="w-[180px] h-10 bg-white font-medium border-gray-200">
              <SelectValue placeholder="Filter by client" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Filter by client</SelectItem>
              {uniqueClients.map(c => (
                <SelectItem key={c as string} value={c as string}>{c as string}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <select
            id="filter-assigned-user"
            aria-label="Filter by assigned user"
            data-testid="filter-assigned-user"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="w-[180px] h-10 rounded-lg border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 cursor-pointer"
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
          
          <Dialog>
            <DialogTrigger render={<Button className="h-10 bg-blue-600 text-white hover:bg-blue-700 font-semibold px-4 new-task" data-action="new-task" />}>
              <Plus className="w-4 h-4 mr-2" /> New Task
            </DialogTrigger>
            <EditTaskDialog onTaskCreated={fetchTasks} />
          </Dialog>
        </div>
      </div>

      <div className="space-y-6" dir={direction}>
        {isLoading ? (
          <div className="py-12 text-center text-gray-500">Loading tasks...</div>
        ) : (
          <>
            {statusFilter === 'open' ? (
              <>
                <SortableTaskList title="Pending" initialTasks={pending} onRefresh={fetchTasks} autoOpenTaskId={autoOpenTaskId} />
                <SortableTaskList title="Working on it / Review" initialTasks={active} onRefresh={fetchTasks} autoOpenTaskId={autoOpenTaskId} />
                <SortableTaskList title="Update Ready" initialTasks={updateReady} onRefresh={fetchTasks} autoOpenTaskId={autoOpenTaskId} />
                <SortableTaskList title="Need Help / Stuck" initialTasks={stuck} onRefresh={fetchTasks} autoOpenTaskId={autoOpenTaskId} />
              </>
            ) : (
              <SortableTaskList title="Completed" initialTasks={completed} onRefresh={fetchTasks} autoOpenTaskId={autoOpenTaskId} />
            )}
            
            {filteredTasks.length === 0 && (
               <div className="text-center py-10 text-gray-500 bg-white border rounded-lg border-dashed">
                 No tasks found matching your search.
               </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}


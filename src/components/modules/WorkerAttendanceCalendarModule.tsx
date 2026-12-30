import * as React from "react"
import { useApp } from "@/context/AppContext"
import { attendanceService } from "@/services/attendanceService"
import type { WorkerAttendanceRecord, AttendanceStatus } from "@/types"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  ChevronLeft,
  ChevronRight,
  UserCheck,
  Search,
  Save,
  HardHat,
  ArrowLeft,
  CalendarDays,
  Building2,
  X,
} from "lucide-react"

function toLocalDateIso(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

export function WorkerAttendanceCalendarModule() {
  const { crew, jobsites, activeJob, foremanName, companyName, role, closeModule, showToast, language } = useApp()
  const isEs = language === "es"
  const today = new Date()
  const todayIso = toLocalDateIso(today)
  const earliestAttendanceDate = new Date(today)
  earliestAttendanceDate.setDate(earliestAttendanceDate.getDate() - 7)
  const minAttendanceDate = toLocalDateIso(earliestAttendanceDate)

  const [viewMode, setViewMode] = React.useState<"daily_punch" | "monthly_calendar" | "worker_history">("daily_punch")
  const [selectedDate, setSelectedDate] = React.useState<string>(() => {
    return toLocalDateIso(new Date())
  })
  const [dateError, setDateError] = React.useState("")
  const [currentMonth, setCurrentMonth] = React.useState<string>(() => {
    const today = new Date()
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`
  })
  const [selectedJobSiteId, setSelectedJobSiteId] = React.useState<string>("all")
  const [selectedWorkerId, setSelectedWorkerId] = React.useState<string>("")
  const [searchWorker, setSearchWorker] = React.useState<string>("")

  // Attendance Records State
  const [records, setRecords] = React.useState<WorkerAttendanceRecord[]>([])
  const [isLoading, setIsLoading] = React.useState(true)
  const [isSaving, setIsSaving] = React.useState(false)

  // Local unsaved edits for daily punch (workerId -> { status, checkInTime, notes })
  const [dailyEdits, setDailyEdits] = React.useState<
    Record<string, { status: AttendanceStatus; checkInTime: string; notes: string }>
  >({})

  const validateAttendanceDate = (date: string): string => {
    if (!date) {
      return isEs ? "Seleccione una fecha de asistencia." : "Please select an attendance date."
    }
    if (date < minAttendanceDate) {
      return isEs
        ? "La asistencia solo se puede registrar para hoy o los 7 días anteriores."
        : "Attendance can only be recorded for today or the previous 7 days."
    }
    if (date > todayIso) {
      return isEs
        ? "No se puede registrar asistencia para una fecha futura."
        : "Attendance cannot be recorded for a future date."
    }
    return ""
  }

  const handleAttendanceDateChange = (date: string) => {
    const error = validateAttendanceDate(date)
    setDateError(error)
    if (error) {
      showToast(isEs ? "Fecha de asistencia no válida" : "Invalid Attendance Date", error, "warning")
      return
    }
    setSelectedDate(date)
    setCurrentMonth(date.slice(0, 7))
  }

  // Load records for the selected month or date
  const loadAttendance = React.useCallback(async () => {
    setIsLoading(true)
    try {
      const data = await attendanceService.getAttendanceRecords({
        strict: role === "superintendent",
        month: currentMonth,
        jobSiteId: role === "superintendent" ? activeJob.id : selectedJobSiteId === "all" ? undefined : selectedJobSiteId,
      })
      setRecords(data)

      // Initialize dailyEdits from existing date records
      const dateRecords = data.filter((r) => r.date === selectedDate)
      const edits: Record<string, { status: AttendanceStatus; checkInTime: string; notes: string }> = {}
      dateRecords.forEach((r) => {
        edits[r.workerId] = {
          status: r.status,
          checkInTime: r.checkInTime || "07:00 AM",
          notes: r.notes || "",
        }
      })
      setDailyEdits(edits)
    } finally {
      setIsLoading(false)
    }
  }, [currentMonth, selectedJobSiteId, selectedDate])

  React.useEffect(() => {
    loadAttendance()
  }, [loadAttendance])

  // Filter crew based on active site
  const siteCrew = React.useMemo(() => {
    return crew.filter((w) => {
      const matchesSite = selectedJobSiteId === "all" ? true : w.jobSiteId === selectedJobSiteId
      const matchesSearch =
        !searchWorker.trim() ||
        (w.name || "").toLowerCase().includes(searchWorker.toLowerCase()) ||
        (w.role || "").toLowerCase().includes(searchWorker.toLowerCase())
      return matchesSite && matchesSearch && w.active !== false
    })
  }, [crew, selectedJobSiteId, searchWorker])

  // Helper for daily edits
  const handleStatusChange = (workerId: string, status: AttendanceStatus) => {
    setDailyEdits((prev) => ({
      ...prev,
      [workerId]: {
        status,
        checkInTime: prev[workerId]?.checkInTime || (status === "absent" ? "" : "07:00 AM"),
        notes: prev[workerId]?.notes || "",
      },
    }))
  }

  const handleMarkAll = (status: AttendanceStatus) => {
    const edits = { ...dailyEdits }
    siteCrew.forEach((w) => {
      edits[w.id] = {
        status,
        checkInTime: status === "absent" ? "" : "07:00 AM",
        notes: edits[w.id]?.notes || "",
      }
    })
    setDailyEdits(edits)
    showToast("Updated", `All ${siteCrew.length} workers marked as ${status.toUpperCase()}`, "info")
  }

  const handleSaveDailyAttendance = async () => {
    const attendanceDateError = validateAttendanceDate(selectedDate)
    setDateError(attendanceDateError)
    if (attendanceDateError) {
      showToast(
        isEs ? "Fecha de asistencia no válida" : "Invalid Attendance Date",
        attendanceDateError,
        "warning"
      )
      return
    }

    setIsSaving(true)
    try {
      const currentJob = jobsites.find((j) => j.id === selectedJobSiteId) || activeJob
      const toSave = siteCrew.map((w) => {
        const edit = dailyEdits[w.id] || { status: "present", checkInTime: "07:00 AM", notes: "" }
        return {
          workerId: w.id,
          workerName: w.name,
          jobSiteId: w.jobSiteId || currentJob.id,
          jobSiteName: currentJob.name,
          date: selectedDate,
          status: edit.status,
          checkInTime: edit.checkInTime,
          notes: edit.notes,
          markedBy: foremanName || (role === "boss" ? "Contractor / Boss" : "Foreman"),
          companyName: companyName || "Titan Concrete & Masonry Contractors LLC",
        }
      })

      await attendanceService.markBulkAttendance(toSave, role === "superintendent")
      showToast("Success", `Attendance for ${selectedDate} saved successfully!`, "success")
      await loadAttendance()
    } catch {
      showToast("Error", "Failed to save attendance records", "error")
    } finally {
      setIsSaving(false)
    }
  }

  // Monthly calendar calculation
  const calendarDays = React.useMemo(() => {
    const [y, m] = currentMonth.split("-").map(Number)
    const firstDayIndex = new Date(y, m - 1, 1).getDay()
    const daysInMonth = new Date(y, m, 0).getDate()

    const days: { day: number; dateStr: string; records: WorkerAttendanceRecord[] }[] = []
    for (let i = 1; i <= daysInMonth; i++) {
      const dateStr = `${y}-${String(m).padStart(2, "0")}-${String(i).padStart(2, "0")}`
      const dayRecs = records.filter((r) => r.date === dateStr)
      days.push({ day: i, dateStr, records: dayRecs })
    }
    return { firstDayIndex, days }
  }, [currentMonth, records])

  // Single worker stats
  const activeWorker = crew.find((w) => w.id === selectedWorkerId) || siteCrew[0]
  const workerMonthRecords = React.useMemo(() => {
    if (!activeWorker) return []
    return records.filter((r) => r.workerId === activeWorker.id)
  }, [activeWorker, records])

  const presentCount = workerMonthRecords.filter((r) => r.status === "present" || r.status === "half_day").length
  const lateCount = workerMonthRecords.filter((r) => r.status === "late").length
  const absentCount = workerMonthRecords.filter((r) => r.status === "absent").length
  const totalDays = workerMonthRecords.length
  const attendanceRate = totalDays > 0 ? Math.round(((presentCount + lateCount) / totalDays) * 100) : 100

  // Month navigation
  const handlePrevMonth = () => {
    const [y, m] = currentMonth.split("-").map(Number)
    const prev = new Date(y, m - 2, 1)
    setCurrentMonth(`${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}`)
  }

  const handleNextMonth = () => {
    const [y, m] = currentMonth.split("-").map(Number)
    const next = new Date(y, m, 1)
    setCurrentMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`)
  }

  return (
    <div className="px-3 sm:px-4 py-3 space-y-3.5 max-w-4xl mx-auto pb-4 animate-in fade-in duration-200">
      {/* Sleek Minimal Header */}
      <div className="flex items-center justify-between gap-2 pt-0.5 pb-1">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={closeModule}
            className="p-1.5 -ml-1 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer shrink-0"
            title="Back"
          >
            <ArrowLeft className="size-4" />
          </button>
          <h2 className="text-sm font-bold text-foreground truncate">{isEs ? "Lista de Asistencia" : "Attendance Roster"}</h2>
        </div>

        {/* Minimal Pill Segmented Switcher */}
        <div className="inline-flex items-center p-0.5 rounded-xl bg-muted/60 border border-border/60 text-xs shrink-0 font-semibold">
          <button
            type="button"
            onClick={() => setViewMode("daily_punch")}
            className={`py-1 px-2.5 rounded-lg text-xs transition-all cursor-pointer ${
              viewMode === "daily_punch" ? "bg-background text-foreground font-bold shadow-2xs" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {isEs ? "Registro" : "Punch"}
          </button>
          <button
            type="button"
            onClick={() => setViewMode("monthly_calendar")}
            className={`py-1 px-2.5 rounded-lg text-xs transition-all cursor-pointer ${
              viewMode === "monthly_calendar" ? "bg-background text-foreground font-bold shadow-2xs" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {isEs ? "Calendario" : "Calendar"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!selectedWorkerId && siteCrew[0]) setSelectedWorkerId(siteCrew[0].id)
              setViewMode("worker_history")
            }}
            className={`py-1 px-2.5 rounded-lg text-xs transition-all cursor-pointer ${
              viewMode === "worker_history" ? "bg-background text-foreground font-bold shadow-2xs" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {isEs ? "Perfiles" : "Profiles"}
          </button>
        </div>
      </div>

      {/* Global Filter Row */}
      <div className="p-3 rounded-2xl bg-card border border-border/70 shadow-xs space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* Job Site Dropdown */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
              {isEs ? "Filtro de Obra" : "Job Site Filter"}
            </label>
            <select
              value={selectedJobSiteId}
              onChange={(e) => setSelectedJobSiteId(e.target.value)}
              className="w-full h-9 rounded-xl border border-border/80 bg-background px-2.5 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-primary truncate"
            >
              <option value="all">{isEs ? `Todas las Obras (${crew.length} trabajadores)` : `All Company Job Sites (${crew.length} workers)`}</option>
              {jobsites
                .filter((j) => !j.name?.startsWith("#") && !j.id?.startsWith("#"))
                .map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name} ({j.jobNumber || j.id})
                  </option>
                ))}
            </select>
          </div>

          {/* Date Picker or Month Switcher */}
          {viewMode === "daily_punch" ? (
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                {isEs ? "Fecha de Asistencia" : "Attendance Date"}
              </label>
              <Input
                type="date"
                min={minAttendanceDate}
                max={todayIso}
                value={selectedDate}
                onChange={(e) => handleAttendanceDateChange(e.target.value)}
                aria-invalid={Boolean(dateError)}
                aria-describedby={dateError ? "attendance-date-error" : undefined}
                className={`h-9 text-xs font-semibold rounded-xl bg-background border-border/80 ${dateError ? "border-destructive focus-visible:ring-destructive" : ""}`}
              />
              {dateError && (
                <p id="attendance-date-error" role="alert" className="text-[11px] font-medium text-destructive">
                  {dateError}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                {isEs ? "Rango de Mes" : "Month Range"}
              </label>
              <div className="flex items-center gap-1.5">
                <Button size="icon" variant="outline" className="size-9 rounded-xl shrink-0" onClick={handlePrevMonth}>
                  <ChevronLeft className="size-4" />
                </Button>
                <div className="flex-1 text-center font-bold text-xs bg-muted/30 py-2 rounded-xl border border-border/60">
                  {new Date(currentMonth + "-01").toLocaleDateString(language === "es" ? "es-ES" : "en-US", {
                    month: "long",
                    year: "numeric",
                  })}
                </div>
                <Button size="icon" variant="outline" className="size-9 rounded-xl shrink-0" onClick={handleNextMonth}>
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Worker Search */}
        <div className="relative">
          <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            placeholder={isEs ? "Buscar trabajadores por nombre o puesto..." : "Search workers by name or craft role..."}
            value={searchWorker}
            onChange={(e) => setSearchWorker(e.target.value)}
            className="h-9 pl-9 pr-8 text-xs font-medium rounded-xl bg-background border-border/80 shadow-2xs"
          />
          {searchWorker && (
            <button
              type="button"
              onClick={() => setSearchWorker("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="size-3" />
            </button>
          )}
        </div>
      </div>

      {/* VIEW 1: DAILY PUNCH-IN & ATTENDANCE SHEET */}
      {viewMode === "daily_punch" && (
        <div className="space-y-3">
          {/* Quick Actions Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-muted/40 border border-border/80 p-2.5 rounded-2xl">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold text-foreground mr-1">{isEs ? "Marcar:" : "Quick Mark:"}</span>
              <button
                type="button"
                onClick={() => handleMarkAll("present")}
                className="text-xs font-bold px-2.5 py-1 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600/20 rounded-xl border border-emerald-600/30 cursor-pointer active:scale-95 transition-all"
              >
                ✓ {isEs ? "Todos Presentes" : "All Present"}
              </button>
              <button
                type="button"
                onClick={() => handleMarkAll("absent")}
                className="text-xs font-bold px-2.5 py-1 bg-rose-600/10 text-rose-700 dark:text-rose-400 hover:bg-rose-600/20 rounded-xl border border-rose-600/30 cursor-pointer active:scale-95 transition-all"
              >
                ✕ {isEs ? "Todos Ausentes" : "All Absent"}
              </button>
            </div>

            <Button
              size="sm"
              onClick={handleSaveDailyAttendance}
              disabled={isSaving}
              className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold gap-1.5 h-9 px-4 rounded-xl shadow-xs cursor-pointer active:scale-95 transition-all shrink-0 w-full sm:w-auto"
            >
              <Save className="size-3.5" />
              <span>{isSaving ? (isEs ? "Guardando..." : "Saving...") : (isEs ? "Guardar Lista de Hoy" : "Save Today's Roster")}</span>
            </Button>
          </div>

          {/* Worker List Cards */}
          <div className="space-y-2.5">
            {siteCrew.length === 0 ? (
              <div className="p-8 text-center bg-card rounded-2xl border border-dashed border-border/80 space-y-3">
                <HardHat className="size-10 mx-auto text-muted-foreground/50" />
                <div>
                  <p className="text-xs font-bold text-foreground">No workers found</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {selectedJobSiteId !== "all"
                      ? "No active workers are assigned to this jobsite."
                      : "No active workers match your search query."}
                  </p>
                </div>
                {selectedJobSiteId !== "all" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedJobSiteId("all")}
                    className="text-xs font-bold rounded-xl"
                  >
                    View All Company Workers ({crew.length})
                  </Button>
                )}
              </div>
            ) : (
              siteCrew.map((worker) => {
                const curEdit = dailyEdits[worker.id] || { status: "present", checkInTime: "07:00 AM", notes: "" }
                const isPresent = curEdit.status === "present"
                const isAbsent = curEdit.status === "absent"
                const isLate = curEdit.status === "late"
                const isHalfDay = curEdit.status === "half_day"
                const jobsite = jobsites.find((j) => j.id === worker.jobSiteId)

                return (
                  <div
                    key={worker.id}
                    className="p-3.5 rounded-2xl border border-border/80 bg-card shadow-2xs transition-all space-y-2.5"
                  >
                    {/* Top Row: Avatar + Name/Trade + Jobsite Badge */}
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`size-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                            isPresent
                              ? "bg-emerald-500/15 text-emerald-700 border border-emerald-500/30"
                              : isAbsent
                              ? "bg-rose-500/15 text-rose-700 border border-rose-500/30"
                              : isLate
                              ? "bg-amber-500/15 text-amber-700 border border-amber-500/30"
                              : "bg-sky-500/15 text-sky-700 border border-sky-500/30"
                          }`}
                        >
                          {worker.name
                            .split(" ")
                            .map((n: string) => n[0])
                            .join("")
                            .substring(0, 2)
                            .toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-foreground truncate">{worker.name}</p>
                          <p className="text-[11px] text-muted-foreground truncate">{worker.role || "Craft Worker"}</p>
                        </div>
                      </div>

                      {jobsite && (
                        <span className="text-[10px] font-medium text-muted-foreground bg-muted/60 px-2 py-0.5 rounded-md border border-border/50 truncate max-w-[130px] shrink-0">
                          {jobsite.name}
                        </span>
                      )}
                    </div>

                    {/* Middle Row: 4 Full-Width Segmented Status Buttons */}
                    <div className="grid grid-cols-4 gap-1 bg-muted/50 p-1 rounded-xl border border-border/60 text-xs font-bold text-center">
                      <button
                        type="button"
                        onClick={() => handleStatusChange(worker.id, "present")}
                        className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          isPresent
                            ? "bg-emerald-600 text-white shadow-2xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {isEs ? "Presente" : "Present"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(worker.id, "late")}
                        className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          isLate
                            ? "bg-amber-500 text-white shadow-2xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {isEs ? "Tarde" : "Late"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(worker.id, "half_day")}
                        className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          isHalfDay
                            ? "bg-sky-600 text-white shadow-2xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {isEs ? "Medio Día" : "Half Day"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(worker.id, "absent")}
                        className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          isAbsent
                            ? "bg-rose-600 text-white shadow-2xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {isEs ? "Ausente" : "Absent"}
                      </button>
                    </div>

                    {/* Bottom Row: Check In Time & Notes (when not absent) */}
                    {!isAbsent && (
                      <div className="flex items-center gap-2 pt-1 border-t border-border/40 text-xs">
                        <div className="flex items-center gap-1.5 text-muted-foreground text-[11px] shrink-0">
                          <Clock className="size-3 text-primary" />
                          <span className="hidden xs:inline">{isEs ? "Entrada:" : "Punch In:"}</span>
                        </div>
                        <input
                          type="text"
                          value={curEdit.checkInTime}
                          onChange={(e) =>
                            setDailyEdits((prev) => ({
                              ...prev,
                              [worker.id]: { ...curEdit, checkInTime: e.target.value },
                            }))
                          }
                          placeholder="07:00 AM"
                          className="h-7.5 w-24 px-2 rounded-lg border border-border/80 bg-background text-xs font-semibold text-center"
                        />
                        <input
                          type="text"
                          value={curEdit.notes}
                          onChange={(e) =>
                            setDailyEdits((prev) => ({
                              ...prev,
                              [worker.id]: { ...curEdit, notes: e.target.value },
                            }))
                          }
                          placeholder={isEs ? "Notas (opcional, ej. retraso en puerta)" : "Notes (optional, e.g. Gate pass delay)"}
                          className="h-7.5 flex-1 px-2.5 rounded-lg border border-border/80 bg-background text-xs placeholder:text-muted-foreground/60 min-w-0"
                        />
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: MONTHLY ATTENDANCE CALENDAR */}
      {viewMode === "monthly_calendar" && (
        <div className="space-y-4">
          <div className="bg-card rounded-2xl border border-border/80 p-3 sm:p-4 shadow-xs">
            {/* Days of week header */}
            <div className="grid grid-cols-7 gap-1 text-center font-bold text-[10.5px] text-muted-foreground uppercase pb-2 border-b border-border/60">
              <span>{isEs ? "Dom" : "Sun"}</span>
              <span>{isEs ? "Lun" : "Mon"}</span>
              <span>{isEs ? "Mar" : "Tue"}</span>
              <span>{isEs ? "Mié" : "Wed"}</span>
              <span>{isEs ? "Jue" : "Thu"}</span>
              <span>{isEs ? "Vie" : "Fri"}</span>
              <span>{isEs ? "Sáb" : "Sat"}</span>
            </div>

            {/* Calendar grid */}
            <div className="grid grid-cols-7 gap-1.5 pt-2">
              {/* Empty padding cells */}
              {Array.from({ length: calendarDays.firstDayIndex }).map((_, i) => (
                <div key={`empty-${i}`} className="h-16 sm:h-20 rounded-xl bg-muted/10 border border-transparent" />
              ))}

              {/* Day cells */}
              {calendarDays.days.map(({ day, dateStr, records: dayRecs }) => {
                const isSelected = dateStr === selectedDate
                const isToday = dateStr === todayIso
                const isAttendanceDateAllowed = !validateAttendanceDate(dateStr)

                const present = dayRecs.filter((r) => r.status === "present" || r.status === "half_day").length
                const absent = dayRecs.filter((r) => r.status === "absent").length
                const late = dayRecs.filter((r) => r.status === "late").length

                return (
                  <div
                    key={dateStr}
                    onClick={() => {
                      if (!isAttendanceDateAllowed) {
                        const error = validateAttendanceDate(dateStr)
                        setDateError(error)
                        showToast(
                          isEs ? "Fecha de asistencia no válida" : "Invalid Attendance Date",
                          error,
                          "warning"
                        )
                        return
                      }
                      handleAttendanceDateChange(dateStr)
                      setViewMode("daily_punch")
                    }}
                    aria-disabled={!isAttendanceDateAllowed}
                    className={`h-16 sm:h-20 rounded-xl p-1 sm:p-1.5 border transition-all flex flex-col justify-between ${
                      isSelected
                        ? "border-primary bg-primary/10 shadow-xs ring-1 ring-primary"
                        : !isAttendanceDateAllowed
                        ? "border-border/40 bg-muted/10 opacity-50 cursor-not-allowed"
                        : isToday
                        ? "border-sky-500/60 bg-sky-500/5"
                        : "border-border/60 bg-muted/20 hover:bg-muted/40 cursor-pointer"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`text-[11px] font-black ${isToday ? "text-sky-600" : "text-foreground"}`}>
                        {day}
                      </span>
                      {dayRecs.length > 0 && (
                        <span className="text-[9px] font-bold text-muted-foreground font-mono">
                          {dayRecs.length} logged
                        </span>
                      )}
                    </div>

                    {dayRecs.length > 0 ? (
                      <div className="space-y-0.5">
                        {present > 0 && (
                          <div className="flex items-center gap-1 text-[9px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/15 px-1 py-0.2 rounded">
                            <span className="size-1.5 rounded-full bg-emerald-600" />
                            <span>{present} Pres</span>
                          </div>
                        )}
                        {absent > 0 && (
                          <div className="flex items-center gap-1 text-[9px] font-bold text-rose-700 dark:text-rose-400 bg-rose-500/15 px-1 py-0.2 rounded">
                            <span className="size-1.5 rounded-full bg-rose-600" />
                            <span>{absent} Abs</span>
                          </div>
                        )}
                        {late > 0 && (
                          <div className="flex items-center gap-1 text-[9px] font-bold text-amber-700 dark:text-amber-400 bg-amber-500/15 px-1 py-0.2 rounded">
                            <span className="size-1.5 rounded-full bg-amber-600" />
                            <span>{late} Late</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-[9.5px] text-muted-foreground/40 italic">No record</span>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: INDIVIDUAL WORKER ATTENDANCE PROFILE & HISTORY */}
      {viewMode === "worker_history" && (
        <div className="space-y-3.5">
          {/* Worker Selector Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {siteCrew.map((w) => {
              const isSelected = (activeWorker?.id || "") === w.id
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setSelectedWorkerId(w.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer border ${
                    isSelected
                      ? "bg-primary text-primary-foreground border-primary shadow-xs"
                      : "bg-card text-muted-foreground hover:text-foreground border-border/80"
                  }`}
                >
                  {w.name}
                </button>
              )
            })}
          </div>

          {activeWorker && (
            <div className="space-y-3">
              {/* Worker Stat Card */}
              <div className="p-4 rounded-3xl bg-card border border-border/80 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="size-11 rounded-2xl bg-primary/10 border border-primary/20 text-primary font-black text-base flex items-center justify-center">
                      {activeWorker.name.charAt(0)}
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-foreground">{activeWorker.name}</h3>
                      <p className="text-xs text-muted-foreground font-medium">{activeWorker.role}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <p className="text-[10px] text-muted-foreground uppercase font-bold">{isEs ? "Confiabilidad Mensual" : "Monthly Reliability"}</p>
                      <p className="text-base font-black text-foreground">{attendanceRate}%</p>
                    </div>
                    <div className="size-9 rounded-xl bg-emerald-500/10 text-emerald-700 flex items-center justify-center font-bold">
                      <UserCheck className="size-5" />
                    </div>
                  </div>
                </div>

                {/* Stat Counters */}
                <div className="grid grid-cols-4 gap-2 pt-2 border-t border-border/60 text-center">
                  <div className="p-2 rounded-xl bg-muted/40">
                    <p className="text-[10px] text-muted-foreground font-bold">{isEs ? "Días Totales" : "Total Days"}</p>
                    <p className="text-sm font-black text-foreground">{totalDays}</p>
                  </div>
                  <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-700">
                    <p className="text-[10px] font-bold">{isEs ? "Presente" : "Present"}</p>
                    <p className="text-sm font-black">{presentCount}</p>
                  </div>
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-700">
                    <p className="text-[10px] font-bold">{isEs ? "Tarde" : "Late"}</p>
                    <p className="text-sm font-black">{lateCount}</p>
                  </div>
                  <div className="p-2 rounded-xl bg-rose-500/10 text-rose-700">
                    <p className="text-[10px] font-bold">{isEs ? "Ausente" : "Absent"}</p>
                    <p className="text-sm font-black">{absentCount}</p>
                  </div>
                </div>
              </div>

              {/* Day-by-Day Log List */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider px-1">
                  {isEs ? `Historial Diario (${currentMonth})` : `Daily Log History (${currentMonth})`}
                </h4>

                {workerMonthRecords.length === 0 ? (
                  <div className="p-6 text-center bg-card rounded-2xl border border-dashed border-border/80">
                    <p className="text-xs font-semibold text-muted-foreground">
                      No attendance logged for {activeWorker.name} in this month range.
                    </p>
                  </div>
                ) : (
                  workerMonthRecords.map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-2xl border border-border/80 bg-card flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`size-2.5 rounded-full shrink-0 ${
                            r.status === "present"
                              ? "bg-emerald-600"
                              : r.status === "absent"
                              ? "bg-rose-600"
                              : r.status === "late"
                              ? "bg-amber-600"
                              : "bg-sky-600"
                          }`}
                        />
                        <div>
                          <p className="font-bold text-foreground">{r.date}</p>
                          <p className="text-[10px] text-muted-foreground truncate">{r.jobSiteName}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        {r.checkInTime && (
                          <div className="text-right">
                            <p className="text-[9.5px] text-muted-foreground">In Time</p>
                            <p className="font-mono font-semibold text-[11px] text-foreground">{r.checkInTime}</p>
                          </div>
                        )}
                        <Badge
                          className={`text-[10px] font-bold capitalize ${
                            r.status === "present"
                              ? "bg-emerald-600 text-white"
                              : r.status === "absent"
                              ? "bg-rose-600 text-white"
                              : r.status === "late"
                              ? "bg-amber-500 text-white"
                              : "bg-sky-600 text-white"
                          }`}
                        >
                          {r.status}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

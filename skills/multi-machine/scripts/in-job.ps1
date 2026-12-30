# taskkill /T misses processes: on "exec", Git Bash starts a new process and ends the old one, and that cuts the tree. A job object holds them all.
param([int]$RunnerPid, [string]$Program, [string]$Script, [switch]$LeaveRunning)
$ErrorActionPreference = "Stop"
Add-Type -TypeDefinition @"
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
public static class KillOnClose {
  [StructLayout(LayoutKind.Sequential)] struct Basic { public long ProcessTime, JobTime; public uint Flags; public UIntPtr MinSet, MaxSet; public uint Active; public UIntPtr Affinity; public uint Priority, Scheduling; }
  [StructLayout(LayoutKind.Sequential)] struct Limits { public Basic Basic; public ulong R1, R2, R3, R4, R5, R6; public UIntPtr M1, M2, M3, M4; }
  [DllImport("kernel32", SetLastError = true)] static extern IntPtr CreateJobObject(IntPtr security, string name);
  [DllImport("kernel32", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int kind, ref Limits limits, uint size);
  [DllImport("kernel32", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
  static IntPtr job = CreateJobObject(IntPtr.Zero, null);
  static void Limit(uint flags) {
    var limits = new Limits();
    limits.Basic.Flags = flags;
    if (!SetInformationJobObject(job, 9, ref limits, (uint)Marshal.SizeOf(limits))) throw new Win32Exception();
  }
  public static void Hold(Process process) {
    Limit(0x2000);
    if (!AssignProcessToJobObject(job, process.Handle)) throw new Win32Exception();
  }
  public static void LetGo() { Limit(0); }
}
"@
$runner = [Diagnostics.Process]::GetProcessById($RunnerPid)
# Node ends its direct children with itself, and the processes of their jobs too. So a command that may outlive Node gets a job that this process is not in.
if (-not $LeaveRunning) { [KillOnClose]::Hold([Diagnostics.Process]::GetCurrentProcess()) }
$start = New-Object Diagnostics.ProcessStartInfo $Program, "`"$Script`""
$start.UseShellExecute = $false
$start.RedirectStandardInput = $LeaveRunning
$command = [Diagnostics.Process]::Start($start)
if ($LeaveRunning) {
  [KillOnClose]::Hold($command)
  $command.StandardInput.WriteLine("held")
  $command.StandardInput.Close()
}
New-Item -ItemType File -Force "$Script.started" | Out-Null
while (-not $command.WaitForExit(1000)) { if ($runner.HasExited) { exit 1 } }
if ($LeaveRunning) { [KillOnClose]::LetGo() }
exit $command.ExitCode

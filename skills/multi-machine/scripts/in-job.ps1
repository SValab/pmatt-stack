# Runs a script in a Windows job object: powershell -File in-job.ps1 <pid of the runner> <program> <script>
# When this process or the runner ends, Windows ends every process that the script started.
# taskkill /T is not enough: Git Bash replaces a process instead of starting a child, and that cuts the tree.
param([int]$RunnerPid, [string]$Program, [string]$Script)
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
  public static void Enter() {
    var job = CreateJobObject(IntPtr.Zero, null);
    var limits = new Limits();
    limits.Basic.Flags = 0x2000;
    if (!SetInformationJobObject(job, 9, ref limits, (uint)Marshal.SizeOf(limits))) throw new Win32Exception();
    if (!AssignProcessToJobObject(job, Process.GetCurrentProcess().Handle)) throw new Win32Exception();
  }
}
"@
$runner = [Diagnostics.Process]::GetProcessById($RunnerPid)
[KillOnClose]::Enter()
$start = New-Object Diagnostics.ProcessStartInfo $Program, "`"$Script`""
$start.UseShellExecute = $false
$command = [Diagnostics.Process]::Start($start)
New-Item -ItemType File "$Script.started" | Out-Null
while (-not $command.WaitForExit(1000)) { if ($runner.HasExited) { exit 1 } }
exit $command.ExitCode

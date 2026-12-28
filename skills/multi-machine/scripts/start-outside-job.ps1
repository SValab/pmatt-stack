# Starts a program that outlives this SSH session: powershell -File start-outside-job.ps1 <command line>
# Windows OpenSSH runs a session in a job object that ends all its processes with the connection. A process leaves it
# only when it is started with CREATE_BREAKAWAY_FROM_JOB, and Node has no option for that flag.
param([string]$CommandLine)
$ErrorActionPreference = "Stop"
Add-Type -TypeDefinition @"
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
public static class Outside {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct Startup { public int Size; public string R1, Desktop, Title; public int X, Y, W, H, CX, CY, Fill, Flags; public short Show, R2; public IntPtr R3, In, Out, Err; }
  [StructLayout(LayoutKind.Sequential)] struct Started { public IntPtr Process, Thread; public int ProcessId, ThreadId; }
  [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool CreateProcess(string program, StringBuilder line, IntPtr process, IntPtr thread, bool inherit, uint flags, IntPtr env, string folder, ref Startup startup, out Started started);
  const uint NoWindow = 0x08000000, Breakaway = 0x01000000;
  const int AccessDenied = 5;
  public static void Start(string line) {
    var startup = new Startup();
    startup.Size = Marshal.SizeOf(startup);
    Started started;
    if (CreateProcess(null, new StringBuilder(line), IntPtr.Zero, IntPtr.Zero, false, NoWindow | Breakaway, IntPtr.Zero, null, ref startup, out started)) return;
    if (Marshal.GetLastWin32Error() != AccessDenied) throw new Win32Exception();
    if (!CreateProcess(null, new StringBuilder(line), IntPtr.Zero, IntPtr.Zero, false, NoWindow, IntPtr.Zero, null, ref startup, out started)) throw new Win32Exception();
  }
}
"@
[Outside]::Start($CommandLine)

param([int]$X = 200, [int]$Y = 380, [string]$Mode = 'relative')
Add-Type -TypeDefinition @"
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
public static class Drive {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] static extern void mouse_event(uint flags, int dx, int dy, uint data, UIntPtr extra);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
  [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint ms);
  static readonly Stopwatch watch = Stopwatch.StartNew();
  static readonly StringBuilder log = new StringBuilder();
  static void Key(byte vk, bool down) { keybd_event(vk, 0, down ? 0u : 2u, UIntPtr.Zero); }
  static void Note(string what) {
    POINT p; GetCursorPos(out p);
    log.Append(watch.ElapsedMilliseconds).Append(' ').Append(what).Append(' ').Append(p.X).Append(',').Append(p.Y).Append("; ");
  }
  static void Wait(double ms) {
    long end = watch.ElapsedTicks + (long)(ms * Stopwatch.Frequency / 1000.0);
    while (watch.ElapsedTicks < end) { Thread.SpinWait(20); }
  }
  static void Move(int count, int dx, bool relative) {
    for (int i = 0; i < count; i++) {
      if (relative) { mouse_event(1, dx, 0, 0, UIntPtr.Zero); }
      else { POINT p; GetCursorPos(out p); SetCursorPos(p.X + dx, p.Y); }
      Wait(8);
      Note("move");
    }
  }
  public static string Run(int x, int y, bool relative) {
    timeBeginPeriod(1);
    Thread.CurrentThread.Priority = ThreadPriority.Highest;
    SetCursorPos(x, y); Thread.Sleep(300);
    Key(0x11, true); Thread.Sleep(20); Key(0x20, true); Thread.Sleep(800);
    Note("start");
    Move(12, 12, relative);
    Key(0x20, false); Key(0x11, false);
    Note("released");
    Move(20, 20, relative);
    return log.ToString();
  }
}
"@
[Drive]::Run($X, $Y, $Mode -eq 'relative')

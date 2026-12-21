param([int]$X = 200, [int]$Y = 380, [int]$Attempts = 10)
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Threading;
public static class Drive {
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] static extern void mouse_event(uint flags, int dx, int dy, uint data, UIntPtr extra);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint ms);
  static void Key(byte vk, bool down) { keybd_event(vk, 0, down ? 0u : 2u, UIntPtr.Zero); }
  static void Move(int count, int dx) {
    for (int i = 0; i < count; i++) { mouse_event(1, dx, 0, 0, UIntPtr.Zero); Thread.Sleep(8); }
  }
  public static void Run(int x, int y) {
    timeBeginPeriod(1);
    SetCursorPos(x, y); Thread.Sleep(300);
    Key(0x11, true); Thread.Sleep(20); Key(0x20, true); Thread.Sleep(800);
    Move(12, 12);
    Key(0x20, false); Key(0x11, false);
    Move(20, 20);
    Thread.Sleep(1200);
  }
}
"@
for ($i = 0; $i -lt $Attempts; $i++) { [Drive]::Run($X, $Y) }

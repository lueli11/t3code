// @ts-nocheck -- throwaway e2e proof: a person's real mouse and keys, and the system file picker, on linux, mac and windows
import * as CP from "node:child_process"; import * as FS from "node:fs"; import * as OS from "node:os"; import * as P from "node:path";
import { out, sleep } from "./e2eSrv.ts"; import * as D from "./e2eDesk.ts";
const PF = process.platform;
const SWIFT = `import Cocoa
setvbuf(stdout, nil, _IOLBF, 0)
func m(_ t: CGEventType, _ p: CGPoint) { let e = CGEvent(mouseEventSource: nil, mouseType: t, mouseCursorPosition: p, mouseButton: .left)!; e.setIntegerValueField(.mouseEventClickState, value: 1); e.post(tap: .cghidEventTap) }
func k(_ c: CGKeyCode, _ f: CGEventFlags) { for d in [true, false] { let e = CGEvent(keyboardEventSource: nil, virtualKey: c, keyDown: d)!; e.flags = f; e.post(tap: .cghidEventTap); usleep(30000) } }
var at = CGPoint(x: 0, y: 0)
print("ready")
while let l = readLine() { let a = l.split(separator: " ").map(String.init)
 switch a[0] {
 case "move": at = CGPoint(x: Double(a[1])!, y: Double(a[2])!); m(.mouseMoved, at); print("ok")
 case "down": m(.leftMouseDown, at); print("ok")
 case "tap": m(.leftMouseDown, at); m(.leftMouseUp, at); print("ok")
 case "up": m(.leftMouseUp, at); print("ok")
 case "key": k(CGKeyCode(Int(a[1])!), CGEventFlags(rawValue: UInt64(a[2])!)); print("ok")
 case "wins": let ws = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as! [[String: Any]]
  print(ws.map { w in let b = w["kCGWindowBounds"] as! [String: Any]; return "\\(w["kCGWindowNumber"]!)|\\(w["kCGWindowOwnerName"] ?? "")|\\(w["kCGWindowLayer"]!)|\\(b["Width"]!)|\\(b["Height"]!)" }.joined(separator: ";"))
 default: print("?") } }
`;
const PS = `
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class H {
 [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
 [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
 [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, UIntPtr e);
 [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
 [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
 public delegate bool Cb(IntPtr h, IntPtr l); [DllImport("user32.dll")] public static extern bool EnumWindows(Cb c, IntPtr l);
 public static string Dialogs() { var o = new List<string>(); EnumWindows((h, l) => { if (IsWindowVisible(h)) { var s = new StringBuilder(99); GetClassName(h, s, 99); if (s.ToString() == "#32770") { var t = new StringBuilder(99); GetWindowText(h, t, 99); uint p; GetWindowThreadProcessId(h, out p); o.Add(h + "|" + t + "|" + p); } } return true; }, IntPtr.Zero); return String.Join(";", o); }
 [StructLayout(LayoutKind.Sequential)] public struct PI { public uint type, id, frame, flags; public IntPtr dev, win; public int x, y, hx, hy, rx, ry, rhx, rhy; public uint time, hist; public int data; public uint keys; public ulong perf; public int change; }
 [StructLayout(LayoutKind.Sequential)] public struct TI { public PI p; public uint flags, mask; public int l, t, r, b, rl, rt, rr, rb; public uint orient, press; }
 [DllImport("user32.dll", SetLastError=true)] public static extern bool InitializeTouchInjection(uint n, uint m);
 [DllImport("user32.dll", SetLastError=true)] public static extern bool InjectTouchInput(uint n, [In] TI[] c);
 public static bool T(int x, int y, uint f) { var c = new TI(); c.p.type = 2; c.p.x = x; c.p.y = y; c.p.flags = f; c.mask = 7; c.l = x - 2; c.r = x + 2; c.t = y - 2; c.b = y + 2; c.orient = 90; c.press = 32000; return InjectTouchInput(1, new[] { c }); }
}
'@
[void][H]::SetProcessDPIAware(); $z=[UIntPtr]::Zero; $x=0; $y=0; [Console]::Out.WriteLine('ready')
while ($null -ne ($l = [Console]::In.ReadLine())) { $a = $l.Split(' ', 3); $r = 'ok'
 switch ($a[0]) {
  'move' { $x=[int]$a[1]; $y=[int]$a[2]; [void][H]::SetCursorPos($x,$y) }
  'down' { [H]::mouse_event(2,0,0,0,$z) }
  'tap' { [H]::mouse_event(2,0,0,0,$z); [H]::mouse_event(4,0,0,0,$z) }
  'up' { [H]::mouse_event(4,0,0,0,$z) }
  'key' { $k=[byte]$a[1]; $m=[byte]$a[2]; if ($m) { [H]::keybd_event($m,0,0,$z) }; [H]::keybd_event($k,0,0,$z); Start-Sleep -Milliseconds 30; [H]::keybd_event($k,0,2,$z); if ($m) { [H]::keybd_event($m,0,2,$z) } }
  'clip' { [System.Windows.Forms.Clipboard]::SetText($l.Substring(5)) }
  'front' { $r = [H]::SetForegroundWindow([IntPtr][long]$a[1]) }
  'wins' { $r = [H]::Dialogs() }
  'tinit' { $r = [H]::InitializeTouchInjection(1,3) }
  'tdown' { $r = "$([H]::T($x,$y,0x10006)) $([Runtime.InteropServices.Marshal]::GetLastWin32Error())" }
  'thold' { $r = "$([H]::T($x,$y,0x20006))" }
  'tup' { $r = "$([H]::T($x,$y,0x40000)) $([Runtime.InteropServices.Marshal]::GetLastWin32Error())" }
  'shot' { $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0,0,0,0,$i.Size); $i.Save($l.Substring(5)); $g.Dispose(); $i.Dispose() }
 }
 [Console]::Out.WriteLine("$r") }
`;
const x = (...a) => { const r = CP.spawnSync("xdotool", a.map(String), { encoding: "utf8", timeout: 8000 }); return r.stdout.trim(); };
export async function hand(root) {
  let line = null, c;
  if (PF !== "linux") {
    let cmd, args; if (PF === "darwin") { const s = P.join(root, "hand.swift"), b = P.join(root, "hand"); FS.writeFileSync(s, SWIFT); D.sh("swiftc", ["-O", s, "-o", b]); cmd = b; args = []; } else { const s = P.join(root, "hand.ps1"); FS.writeFileSync(s, PS); cmd = "pwsh"; args = ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", s]; }
    c = CP.spawn(cmd, args, { stdio: ["pipe", "pipe", "inherit"], env: D.cleanEnv() }); let buf = ""; const waits = [], got = []; c.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); const w = waits.shift(); w ? w(l) : got.push(l); } });
    const next = () => new Promise((r) => (got.length ? r(got.shift()) : waits.push(r))); await Promise.race([next(), sleep(90_000).then(() => { throw new Error("hand did not start"); })]); line = async (s) => { c.stdin.write(s + "\n"); return Promise.race([next(), sleep(15_000).then(() => { throw new Error("hand stuck: " + s.slice(0, 40)); })]); };
  }
  let base = new Set();
  const macWins = async () => (await line("wins")).split(";").map((w) => w.split("|")).filter((w) => /T3 Code|Open and Save/.test(w[1]) && Number(w[3]) > 300 && Number(w[4]) > 200);
  const h = {
    raw: (s) => line(s),
    move: async (px, py) => { PF === "linux" ? x("mousemove", Math.round(px), Math.round(py)) : await line(`move ${Math.round(px)} ${Math.round(py)}`); },
    down: async () => { PF === "linux" ? x("mousedown", 1) : await line("down"); }, up: async () => { PF === "linux" ? x("mouseup", 1) : await line("up"); },
    /** Down and up with nothing in between, quicker than a hand. */
    tap: async () => { PF === "linux" ? x("click", 1) : await line("tap"); },
    /** Windows of the app that were not there at `rest()`, or the systems' own dialog windows. */
    rest: async () => { if (PF === "darwin") base = new Set((await macWins()).map((w) => w[0])); },
    pickers: async () => PF === "linux" ? x("search", "--onlyvisible", "--name", "^Open File").split("\n").filter(Boolean) : PF === "darwin" ? (await macWins()).filter((w) => !base.has(w[0])).map((w) => w.join("|")) : (await line("wins")).split(";").filter((w) => /\|Open\|/.test(w)),
    escape: async () => { for (let i = 0; i < 4; i++) { const p = await h.pickers(); if (!p.length) return true; if (PF === "linux") { x("windowactivate", p[0]); await sleep(150); x("key", "Escape"); } else if (PF === "darwin") await line("key 53 0"); else { await line(`front ${p[0].split("|")[0]}`); await sleep(100); await line("key 27 0"); } await sleep(700); } return !(await h.pickers()).length; },
    choose: async (file, look = async () => {}) => { const p = await h.pickers(); if (!p.length) return false;
      if (PF === "linux") { x("windowactivate", p[0]); await sleep(300); const g = Object.fromEntries(x("getwindowgeometry", "--shell", p[0]).split("\n").map((l) => l.split("="))), at = async (dx, dy, n) => { x("mousemove", Number(g.X) + dx, Number(g.Y) + dy); await sleep(120); x("click", "--repeat", n, "--delay", 90, 1); await sleep(900); }; await at(60, 60, 1); await look("home"); await at(300, 86, 1); await look("row"); const how = process.env.E2E_HOW ?? "alt"; out(`focus ${x("getwindowfocus", "getwindowname")}, dialog ${JSON.stringify(g)}`); if (how === "alt") x("key", "--clearmodifiers", "alt+o"); if (how === "slow") { x("mousemove", Number(g.X) + 1074, Number(g.Y) + 800); await sleep(400); x("mousedown", 1); await sleep(120); x("mouseup", 1); } if (how === "return") x("key", "Return"); await sleep(900); await look(how); }
      else if (PF === "darwin") { CP.spawnSync("pbcopy", { input: file }); const CMD = 0x100000, SH = 0x20000; await line(`key 5 ${CMD | SH}`); await sleep(1200); await line(`key 0 ${CMD}`); await line(`key 9 ${CMD}`); await sleep(900); await line("key 36 0"); await sleep(1200); await line("key 36 0"); }
      else { await line(`front ${p[0].split("|")[0]}`); await line(`clip ${file}`); await sleep(400); await line("key 65 17"); await line("key 86 17"); await sleep(500); await line("key 13 0"); }
      return !!(await D.until(async () => !(await h.pickers()).length, 5000)); },
    /** Real keys on the X display. */
    key: async (k) => { x("key", k); }, keydown: (k) => x("keydown", k), keyup: (k) => x("keyup", k),
    touch: PF === "win32" ? async (what) => line(what) : null,
    screen: async (n) => { const name = `${D.LABEL}-${PF}-${n}`; if (PF === "linux") { FS.mkdirSync("/home/user/shots", { recursive: true }); CP.spawnSync("import", ["-window", "root", `/home/user/shots/${name}.png`], { timeout: 15_000 }); return; } const f = P.join(OS.tmpdir(), `${name}.png`); if (PF === "darwin") { CP.spawnSync("screencapture", ["-x", f]); CP.spawnSync("sips", ["-Z", "1024", f]); } else await line(`shot ${f}`); if (FS.existsSync(f)) await D.png(name, FS.readFileSync(f)); else out(`no screen ${name}`); },
    stop: () => { c?.stdin.end(); c?.kill(); },
  };
  return h;
}

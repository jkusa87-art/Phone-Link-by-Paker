// Atrapa adb do testu okna z ekranem telefonu: zachowuje się jak jeden podłączony telefon, a zamiast programu scrcpy na telefonie wysyła nagrany obraz.
using System; using System.Collections.Generic; using System.IO; using System.Net; using System.Net.Sockets; using System.Text; using System.Threading;
static class FakeAdb {
  static string dir = Environment.GetEnvironmentVariable("PAKER_FAKE_DIR");
  static void Log(string s) { for (int i = 0; i < 50; i++) try { File.AppendAllText(Path.Combine(dir, "adb.log"), s + "\n"); return; } catch (IOException) { Thread.Sleep(10); } }
  static byte[] Be(uint v) { return new byte[] { (byte)(v >> 24), (byte)(v >> 16), (byte)(v >> 8), (byte)v }; }
  static int Main(string[] a) {
    string s = string.Join(" ", a); Log(s);
    if (s.StartsWith("devices")) { Console.Write("List of devices attached\nFAKE1                  device product:x model:Paker_Test device:x transport_id:1\n\n"); return 0; }
    if (s.Contains(" reverse ")) return 1;
    if (s.Contains(" forward tcp:") && s.Contains("localabstract:")) { File.WriteAllText(Path.Combine(dir, "port"), a[3].Substring(4)); return 0; }
    if (s.Contains(" forward tcp:0")) return 1; // samej aplikacji Paker na tym telefonie nie ma
    if (s.Contains("ro.build.version.sdk")) { Console.WriteLine("34"); return 0; }
    string have = Path.Combine(dir, "zainstalowany"); if (s.Contains("dumpsys package")) { Console.WriteLine(File.Exists(have) ? "versionName=99.0.0" : "Unable to find package"); return 0; }
    if (s.Contains("ro.product.model")) { Console.WriteLine("Paker Test"); return 0; }
    if (a.Length > 4 && a[2] == "install") { if (new FileInfo(a[4]).Length < 500000) return 1; File.WriteAllText(have, "1"); Console.WriteLine("Success"); return 0; }
    if (s.Contains("app_process")) return Serve(s);
    return 0;
  }
  static int Serve(string s) {
    var l = new TcpListener(IPAddress.Loopback, int.Parse(File.ReadAllText(Path.Combine(dir, "port")))); l.Start();
    var v = l.AcceptTcpClient().GetStream(); v.WriteByte(0); if (!s.Contains("audio=false")) { var q = l.AcceptTcpClient().GetStream(); q.Write(Be(0), 0, 4); }
    var c = l.AcceptTcpClient().GetStream(); var name = new byte[64]; Encoding.ASCII.GetBytes("Paker Test").CopyTo(name, 0); v.Write(name, 0, 64); v.Write(Encoding.ASCII.GetBytes("h264"), 0, 4);
    var h = new byte[12]; h[0] = 0x80; Be(360).CopyTo(h, 4); Be(640).CopyTo(h, 8); v.Write(h, 0, 12); Console.WriteLine("[server] INFO: Device: Paker");
    new Thread(() => { try { var b = new byte[4096]; int n; while ((n = c.Read(b, 0, b.Length)) > 0) Log("CONTROL " + BitConverter.ToString(b, 0, n)); } catch (IOException) { } Log("KONIEC"); Environment.Exit(0); }).Start();
    byte[] f = File.ReadAllBytes(Path.Combine(dir, "e.h264")); var at = new List<int>(); for (int i = 0; i + 5 < f.Length; i++) if (f[i] == 0 && f[i + 1] == 0 && f[i + 2] == 0 && f[i + 3] == 1 && f[i + 4] == 9) at.Add(i); at.Add(f.Length);
    ulong pts = 0; for (int k = 0; ; k = (k + 1) % (at.Count - 1)) { int len = at[k + 1] - at[k]; ulong p = pts | (k % 30 == 0 ? 1UL << 61 : 0); Be((uint)(p >> 32)).CopyTo(h, 0); Be((uint)p).CopyTo(h, 4); Be((uint)len).CopyTo(h, 8); try { v.Write(h, 0, 12); v.Write(f, at[k], len); } catch (IOException) { return 0; } pts += 33333; Thread.Sleep(33); }
  }
}

// SPDX-License-Identifier: GPL-3.0-or-later
using System.Text.Json;
using MediaBrowser.Controller.MediaEncoding;

var count = 0;
void Check(bool value, string name)
{
    if (!value) throw new InvalidOperationException(name);
    count++;
}
Dictionary<string, string> Options(string gain = "6", string dialogue = "true", string night = "false") => new()
{
    ["de-dialogue"] = dialogue, ["de-gain"] = gain, ["de-night"] = night
};
Check(DeAudioProfile.Parse(new Dictionary<string, string>()) is null, "No profile preserves original");
Check(DeAudioProfile.Parse(Options(dialogue: "false")) is null, "Off preserves original");
foreach (var bad in new[] { "-1", "12.1", "NaN", "Infinity", "6,volume=9", "6,2", "1e1", "", " 6" })
{
    try { DeAudioProfile.Parse(Options(bad)); throw new InvalidOperationException("Accepted bad gain: " + bad); }
    catch (ArgumentException) { count++; }
}
foreach (var options in new[] { Options(dialogue: "1"), Options(night: "True"), new Dictionary<string, string> { ["de-path"] = "movie" }, new Dictionary<string, string> { ["de-gain"] = "6" } })
{
    try { DeAudioProfile.Parse(options); throw new InvalidOperationException("Accepted malformed profile"); }
    catch (ArgumentException) { count++; }
}
foreach (var layout in new string?[] { null, "stereo", "6 channels", "7.1(wide)" })
{
    try { DeAudioProfile.Parse(Options())!.Filter(layout); throw new InvalidOperationException("Guessed layout"); }
    catch (ArgumentException) { count++; }
}
Check(DeAudioProfile.Parse(Options())!.CacheKey != DeAudioProfile.Parse(Options("3"))!.CacheKey, "Gain separates cache");
Check(DeAudioProfile.Parse(Options(dialogue: "false", night: "true"))!.CacheKey == DeAudioProfile.Parse(Options("12", "false", "true"))!.CacheKey, "Inactive gain normalized");
using var vectors = JsonDocument.Parse(File.ReadAllText(args[0]));
foreach (var vector in vectors.RootElement.EnumerateArray())
{
    var layout = vector.GetProperty("layout").GetString();
    var gain = vector.GetProperty("gain").GetString()!;
    var dialogue = vector.GetProperty("dialogue").GetString()!;
    var night = vector.GetProperty("night").GetString()!;
    Check(DeAudioProfile.Parse(Options(gain, dialogue, night))!.Filter(layout) == vector.GetProperty("graph").GetString(), "Native/JS filter parity: " + vector);
}
Console.WriteLine($"PASS: {count} native contract assertions");

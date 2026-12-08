// SPDX-License-Identifier: GPL-3.0-or-later
#pragma warning disable CS1591
using System;
using System.Collections.Generic;
using System.Globalization;

namespace MediaBrowser.Controller.MediaEncoding;

/// <summary>Immutable per-request audio profile; contains no paths or arbitrary filters.</summary>
public sealed class DeAudioProfile
{
    private const string Limiter = "alimiter=limit=0.95:level=false:latency=true";
    private const string NightFilter = "dynaudnorm=f=250:g=15:p=0.9";

    private DeAudioProfile(bool dialogue, double gainDb, bool night)
    {
        Dialogue = dialogue;
        GainDb = dialogue ? gainDb : 0;
        Night = night;
    }

    public bool Dialogue { get; }

    public double GainDb { get; }

    public bool Night { get; }

    public string CacheKey => FormattableString.Invariant($"de-v1:{Dialogue}:{GainDb:R}:{Night}");

    public static DeAudioProfile? Parse(IReadOnlyDictionary<string, string> options)
    {
        var present = false;
        foreach (var key in options.Keys)
        {
            if (!key.StartsWith("de-", StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            present = true;
            if (key is not ("de-dialogue" or "de-gain" or "de-night"))
            {
                throw new ArgumentException("Unknown DE audio option.", nameof(options));
            }
        }

        if (!present)
        {
            return null;
        }

        if (!options.TryGetValue("de-dialogue", out var dialogueText)
            || !options.TryGetValue("de-night", out var nightText)
            || !options.TryGetValue("de-gain", out var gainText)
            || dialogueText is not ("true" or "false")
            || nightText is not ("true" or "false")
            || !double.TryParse(gainText, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var gain)
            || !double.IsFinite(gain) || gain < 0 || gain > 12)
        {
            throw new ArgumentException("Invalid DE audio profile. Gain must be 0–12 dB.", nameof(options));
        }

        var dialogue = dialogueText == "true";
        var night = nightText == "true";
        return dialogue || night ? new DeAudioProfile(dialogue, gain, night) : null;
    }

    public string Filter(string? layout)
    {
        // Never infer a center from channel count alone.
        var pairs = layout switch
        {
            "3.0" or "3.1" => Array.Empty<(string Left, string Right)>(),
            "5.0" or "5.1" => new[] { (Left: "BL", Right: "BR") },
            "5.0(side)" or "5.1(side)" => new[] { (Left: "SL", Right: "SR") },
            "7.1" => new[] { (Left: "BL", Right: "BR"), (Left: "SL", Right: "SR") },
            _ => throw new ArgumentException("DE requires a known surround layout with a discrete center channel.", nameof(layout))
        };

        var filter = "aformat=channel_layouts=stereo";
        if (Dialogue)
        {
            var center = (Math.Sqrt(0.5) * Math.Pow(10, GainDb / 20)).ToString("F10", CultureInfo.InvariantCulture);
            var left = "FL+" + center + "*FC";
            var right = "FR+" + center + "*FC";
            foreach (var pair in pairs)
            {
                left += "+0.7071067812*" + pair.Left;
                right += "+0.7071067812*" + pair.Right;
            }

            filter = "pan=stereo|FL=" + left + "|FR=" + right;
        }

        return filter + (Night ? "," + NightFilter : string.Empty) + "," + Limiter;
    }
}

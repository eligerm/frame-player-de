// SPDX-License-Identifier: GPL-3.0-or-later
using System;
using System.Collections.Generic;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Controller.IO;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.MediaEncoding;
using MediaBrowser.Controller.Streaming;
using MediaBrowser.Model.Configuration;
using MediaBrowser.Model.Dlna;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.MediaInfo;
using Moq;
using Xunit;
using IConfiguration = Microsoft.Extensions.Configuration.IConfiguration;

namespace Jellyfin.Controller.Tests.MediaEncoding;

public class EncodingHelperDeAudioTests
{
    [Fact]
    public void Profile_ReplacesDefaultDownmixWithoutDoublingIt()
    {
        var state = State();
        state.BaseRequest.DeAudio = Profile();
        var filter = Helper().GetAudioFilterParam(state, new EncodingOptions { DownMixAudioBoost = 5 });
        Assert.Equal(" -af \"" + Profile().Filter("5.1(side)") + "\"", filter);
        Assert.DoesNotContain("volume=5", filter, StringComparison.Ordinal);
    }

    [Fact]
    public void DisabledProfile_PreservesUpstreamDownmix()
    {
        var state = State();
        var filter = Helper().GetAudioFilterParam(state, new EncodingOptions { DownMixAudioBoost = 2 });
        Assert.Contains("volume=2", filter, StringComparison.Ordinal);
        Assert.DoesNotContain("alimiter", filter, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("copy", 2)]
    [InlineData("aac", 6)]
    public void Profile_RefusesAudioCopyOrNonStereoOutput(string codec, int channels)
    {
        var state = State();
        state.BaseRequest.DeAudio = Profile();
        state.OutputAudioCodec = codec;
        state.OutputAudioChannels = channels;
        Assert.Throws<InvalidOperationException>(() => Helper().GetAudioFilterParam(state, new EncodingOptions()));
    }

    [Fact]
    public void Profile_UsesSelectedStreamLayout()
    {
        var state = State();
        state.BaseRequest.DeAudio = Profile();
        state.AudioStream.ChannelLayout = "stereo";
        Assert.Throws<ArgumentException>(() => Helper().GetAudioFilterParam(state, new EncodingOptions()));
    }

    [Fact]
    public void Profile_PreservesSubtitleTimestampAdjustment()
    {
        var state = new EncodingJobInfo(TranscodingJobType.Progressive)
        {
            AudioStream = new MediaStream { Type = MediaStreamType.Audio, Index = 1, Channels = 6, ChannelLayout = "5.1(side)" },
            SubtitleStream = new MediaStream { Type = MediaStreamType.Subtitle, Codec = "srt" },
            SubtitleDeliveryMethod = SubtitleDeliveryMethod.Encode,
            BaseRequest = new VideoRequestDto { StartTimeTicks = TimeSpan.FromSeconds(90).Ticks, DeAudio = Profile() },
            OutputAudioChannels = 2,
            OutputAudioCodec = "aac"
        };
        var filter = Helper().GetAudioFilterParam(state, new EncodingOptions());
        Assert.Contains(Profile().Filter("5.1(side)") + ",asetpts=PTS-90/TB", filter, StringComparison.Ordinal);
    }

    private static DeAudioProfile Profile() => DeAudioProfile.Parse(new Dictionary<string, string>
    {
        ["de-dialogue"] = "true", ["de-gain"] = "6", ["de-night"] = "true"
    })!;

    private static EncodingJobInfo State() => new(TranscodingJobType.Hls)
    {
        AudioStream = new MediaStream { Type = MediaStreamType.Audio, Index = 1, Channels = 6, ChannelLayout = "5.1(side)" },
        BaseRequest = new VideoRequestDto(),
        OutputAudioChannels = 2,
        OutputAudioCodec = "aac"
    };

    private static EncodingHelper Helper() => new(
        Mock.Of<IApplicationPaths>(),
        Mock.Of<IMediaEncoder>(),
        Mock.Of<ISubtitleEncoder>(),
        Mock.Of<IConfiguration>(),
        Mock.Of<IConfigurationManager>(),
        Mock.Of<IPathManager>());
}

#!/usr/bin/env python3
"""Apply reviewed, version-pinned DE seams to a clean Jellyfin source checkout."""
import pathlib
import shutil
import subprocess
import sys

BASE = '83d0d0e7f76e23e2e085c8ff67d28b772d35967d'
OWN = pathlib.Path(__file__).resolve().parents[1]
root = pathlib.Path(sys.argv[1]).resolve()
head = subprocess.check_output(['git', '-C', str(root), 'rev-parse', 'HEAD'], text=True).strip()
if head != BASE or subprocess.check_output(['git', '-C', str(root), 'status', '--porcelain'], text=True).strip():
    sys.exit('Expected a clean Jellyfin Server checkout at ' + BASE)

edits = {}
def replace(path, old, new):
    body = edits.get(path, (root / path).read_text())
    if body.count(old) != 1:
        sys.exit('Upstream seam mismatch: ' + path)
    edits[path] = body.replace(old, new)

replace('MediaBrowser.Controller/MediaEncoding/BaseEncodingJobOptions.cs',
        '        public Dictionary<string, string> StreamOptions { get; set; }',
        '        public Dictionary<string, string> StreamOptions { get; set; }\n\n        public DeAudioProfile DeAudio { get; set; }')

replace('MediaBrowser.Controller/MediaEncoding/EncodingHelper.cs',
        '            if (channels is 2 && state.AudioStream?.Channels is > 2)',
        '''            if (state.BaseRequest.DeAudio is not null)
            {
                if (IsCopyCodec(state.OutputAudioCodec) || channels != 2)
                {
                    throw new InvalidOperationException("DE audio must be encoded to stereo.");
                }

                filters.Add(state.BaseRequest.DeAudio.Filter(state.AudioStream?.ChannelLayout));
            }
            else if (channels is 2 && state.AudioStream?.Channels is > 2)''')

replace('Jellyfin.Api/Helpers/StreamingHelpers.cs',
        'using Jellyfin.Data.Enums;',
        'using Jellyfin.Data;\nusing Jellyfin.Data.Enums;\nusing Jellyfin.Database.Implementations.Enums;')

replace('Jellyfin.Api/Helpers/StreamingHelpers.cs',
        '            state.OutputAudioBitrate = state.AudioStream.BitRate ?? 0;',
        '            state.OutputAudioBitrate = state.AudioStream?.BitRate ?? 0;')

replace('Jellyfin.Api/Helpers/StreamingHelpers.cs',
        '        var encodingOptions = serverConfigurationManager.GetEncodingOptions();',
        '''        // DE is opt-in per stream and available only in the isolated development host.
        DeAudioProfile? deAudio;
        try
        {
            deAudio = DeAudioProfile.Parse(streamingRequest.StreamOptions!);
        }
        catch (ArgumentException ex)
        {
            throw new BadHttpRequestException(ex.Message);
        }

        if (deAudio is not null)
        {
            if (Environment.GetEnvironmentVariable("JELLYFIN_DE_AUDIO") != "1")
            {
                throw new BadHttpRequestException("DE audio is not enabled on this server.");
            }

            if (state.User is null || !item.IsVisible(state.User)
                || !state.User.HasPermission(PermissionKind.EnableAudioPlaybackTranscoding))
            {
                throw new BadHttpRequestException("DE audio requires an authorized user with audio transcoding permission.", StatusCodes.Status403Forbidden);
            }

            if (streamingRequest.Static || !state.IsInputVideo)
            {
                throw new BadHttpRequestException("DE audio requires a video transcoding request.");
            }

            streamingRequest.DeAudio = deAudio;
            streamingRequest.AudioCodec = "aac";
            state.SupportedAudioCodecs = new[] { "aac" };
            streamingRequest.AllowAudioStreamCopy = false;
            streamingRequest.AudioChannels = 2;
            streamingRequest.MaxAudioChannels = 2;
            streamingRequest.TranscodingMaxAudioChannels = 2;
            streamingRequest.AudioBitRate = 320000;
        }

        var encodingOptions = serverConfigurationManager.GetEncodingOptions();''')

replace('Jellyfin.Api/Helpers/StreamingHelpers.cs',
        '        string? containerInternal = Path.GetExtension(state.RequestedUrl);',
        '''        if (deAudio is not null)
        {
            try
            {
                _ = deAudio.Filter(state.AudioStream?.ChannelLayout);
            }
            catch (ArgumentException ex)
            {
                throw new BadHttpRequestException(ex.Message);
            }
        }

        string? containerInternal = Path.GetExtension(state.RequestedUrl);''')

replace('Jellyfin.Api/Helpers/StreamingHelpers.cs',
        '        var ext = string.IsNullOrWhiteSpace(state.OutputContainer)',
        '''        // Reassert after upstream TryStreamCopy/codec selection. Never copy enabled DE audio.
        if (deAudio is not null)
        {
            state.OutputAudioCodec = "aac";
            state.OutputAudioChannels = 2;
            state.OutputAudioBitrate = 320000;
        }

        var ext = string.IsNullOrWhiteSpace(state.OutputContainer)''')

replace('Jellyfin.Api/Helpers/StreamingHelpers.cs',
        '        var data = $"{state.MediaPath}-{state.UserAgent}-{deviceId!}-{playSessionId!}";',
        '''        var data = $"{state.MediaPath}-{state.UserAgent}-{deviceId!}-{playSessionId!}";
        if (state.Request.DeAudio is not null)
        {
            // Keep profile variants separate even when the caller reuses a playback session.
            data += $"-{state.Request.DeAudio.CacheKey}-{state.AudioStream?.Index}";
        }''')

# All anchors are checked before any file is changed.
for path, body in edits.items():
    (root / path).write_text(body)
shutil.copyfile(OWN / 'server/DeAudioProfile.cs', root / 'MediaBrowser.Controller/MediaEncoding/DeAudioProfile.cs')
shutil.copyfile(OWN / 'server/EncodingHelperDeAudioTests.cs', root / 'tests/Jellyfin.Controller.Tests/MediaEncoding/EncodingHelperDeAudioTests.cs')
print('Applied DE profile, validation, encoding and cache seams to ' + BASE)

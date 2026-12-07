-- DE integration seam: hold decoding until the frontend resolves subtitles.
-- The deadline also releases playback if the webview or network stops responding.
local pending = nil
local sequence = 0
local function has_subs()
    for _, track in ipairs(mp.get_property_native('track-list', {})) do
        if track.type == 'sub' then return true end
    end
    return false
end
local function finish()
    if not pending then return end
    local p = pending
    pending = nil
    p.timer:kill()
    mp.set_property('user-data/de-auto-subs-request', '')
    p.hook:cont()
end
mp.observe_property('playback-abort', 'bool', function(_, aborted)
    if aborted then finish() end
end)
mp.observe_property('user-data/de-auto-subs-enabled', 'native', function(_, enabled)
    if enabled ~= 'yes' then finish() end
end)
mp.register_script_message('ready', function(token, path)
    if not pending or pending.token ~= token then return end
    if path and path ~= '' and not has_subs()
        and not mp.get_property_native('playback-abort', false) then
        -- Synchronous sub-add works here, before default track selection.
        local _, err = mp.command_native({'sub-add', path, 'select'})
        if err then mp.msg.warn('Automatic subtitle attachment failed') end
    end
    finish()
end)
mp.add_hook('on_preloaded', 50, function(hook)
    local supplied = mp.get_property_native('user-data/de-auto-subs-supplied', '')
    mp.set_property('user-data/de-auto-subs-supplied', '')
    if supplied ~= '' and supplied == mp.get_property('path') then return end
    local video = false
    local fps = 0
    for _, track in ipairs(mp.get_property_native('track-list', {})) do
        if track.type == 'video' and not track.albumart then
            video = true
            fps = track['demux-fps'] or fps
        end
    end
    if not video then return end
    if mp.get_property_native('user-data/de-auto-subs-enabled') ~= 'yes' or has_subs() then return end
    sequence = sequence + 1
    local token = tostring(sequence)
    hook:defer()
    local deadline = mp.get_time() + 40
    pending = {hook = hook, token = token, timer = mp.add_periodic_timer(0.1, function()
        if mp.get_property_native('playback-abort', false)
            or mp.get_property_native('user-data/de-auto-subs-enabled') ~= 'yes'
            or mp.get_time() >= deadline then finish() end
    end)}
    mp.set_property_native('user-data/de-auto-subs-request', {
        token = token, path = mp.get_property('path', ''),
        fps = fps
    })
end)

mp.set_property_native('user-data/de-auto-subs-ready', true)

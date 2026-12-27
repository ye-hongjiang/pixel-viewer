#!/usr/bin/env bash
# Only in the disposable, offline Xvfb container described in docs/build.md.
set -euo pipefail
export LANG=C.UTF-8 XDG_CONFIG_HOME="$(mktemp -d)" HOME="$(mktemp -d)"
# Put exactly two known images in the picker's Home folder.
python3 - <<'PY'
import os, struct, zlib
def chunk(name, data):
    return struct.pack('>I',len(data))+name+data+struct.pack('>I',zlib.crc32(name+data))
for i in [11,22]:
    image = bytes.fromhex('89504e470d0a1a0a') + chunk(b'IHDR',struct.pack('>IIBBBBB',1,1,8,6,0,0,0))
    image += chunk(b'IDAT',zlib.compress(bytes([0,i,2,3,255])))+chunk(b'IEND',b'')
    with open(os.path.expanduser('~/frame%d.png'%i),'wb') as f:
        f.write(image)
PY
openbox >/tmp/window-manager.log 2>&1 &
timeout 10 bash -c 'until xdotool get_desktop >/dev/null 2>&1; do sleep 0.1; done'
app=(/opt/pixel-viewer/pixel-viewer)
if [[ ${1:-} == standalone ]]; then app+=(--no-sandbox); fi
"${app[@]}" >/tmp/viewer.log 2>&1 &
pid=$!
win=$(timeout 30 xdotool search --sync --onlyvisible --limit 1 --name '^Pixel Viewer$') || { cat /tmp/viewer.log; exit 1; }
xdotool windowactivate --sync "$win" mousemove 1 1
sleep 3
read_color() {
    xdotool key ctrl+c sleep .5
    python3 - <<'PY'
import gi
gi.require_version('Gtk', '3.0')
from gi.repository import Gtk,Gdk
print(Gtk.Clipboard.get(Gdk.SELECTION_CLIPBOARD).wait_for_text())
PY
}
first=$(read_color)
echo "Sample $first"
[[ "$first" == "#FFC9AFFF" ]] || { tail /tmp/viewer.log; exit 1; }
xdotool key p
# Hover a different image over the app, then cancel by releasing over the source.
python3 - <<'PY'
from pathlib import Path
import subprocess
import gi
gi.require_version('Gtk', '3.0')
from gi.repository import Gtk, Gdk, GLib
source = Gtk.Window(type=Gtk.WindowType.POPUP)
source.move(10, 666)
source.set_default_size(95, 90)
button = Gtk.Button(label='Images')
button.drag_source_set(Gdk.ModifierType.BUTTON1_MASK, [], Gdk.DragAction.COPY)
button.drag_source_add_uri_targets()
def offer(widget, context, data, info, stamp):
    data.set_uris([(Path.home() / 'frame11.png').as_uri()])
button.connect('drag-data-get', offer)
source.add(button)
source.show_all()
event = subprocess.Popen('xdotool sleep .4 mousemove 55 710 mousedown 1 sleep .3 mousemove 86 701 sleep .4 mousemove 245 548 sleep .5 mousemove 355 466 sleep .5 mousemove 75 705 sleep .5 mouseup 1'.split())
GLib.timeout_add(3600, Gtk.main_quit)
Gtk.main()
assert event.wait(timeout=5) == 0
PY
xdotool windowactivate --sync "$win" mousemove 1 1 sleep .4
[[ "$(read_color)" == "$first" ]]

# Offer a PNG on the isolated X clipboard and leave the provider alive until read.
python3 - <<'PY'
import subprocess
import gi
gi.require_version('Gtk', '3.0')
from gi.repository import Gtk, Gdk, GdkPixbuf, GLib
image = GdkPixbuf.Pixbuf.new(GdkPixbuf.Colorspace.RGB, True, 8, 1, 1)
image.fill(0x4D090AFF)
Gtk.Clipboard.get(Gdk.SELECTION_CLIPBOARD).set_image(image)
subprocess.run(['xdotool', 'key', 'ctrl+v'], check=True)
GLib.timeout_add(1800, Gtk.main_quit)
Gtk.main()
PY
[[ "$(read_color)" == '#4D090AFF' ]]
xdotool key ctrl+w sleep .5
[[ "$(read_color)" == "$first" ]]
xdotool key g key plus key space key h key v sleep .5
[[ "$(read_color)" == "$first" ]]
xdotool key shift+Right sleep .5
next=$(read_color)
echo "Moved $next"
[[ "$next" != "$first" && "$next" =~ ^#[A-F0-9]{8}$ ]]
# Exercise the native multi-select picker on an isolated X display.
xdotool key ctrl+o
picker=$(timeout 15 xdotool search --sync --onlyvisible --limit 1 --name '^Open')
xdotool windowactivate --sync "$picker" key alt+Home sleep 1
xdotool mousemove --window "$picker" 205 115 click 1 key ctrl+a sleep .5
# The default response to Return differs across GTK dialogs. Click Open explicitly.
read -r width height < <(xdotool getwindowgeometry "$picker" | awk -F'[ x]+' '/Geometry:/ {print $(NF-1),$NF}')
xdotool mousemove --window "$picker" "$((width-52))" "$((height-25))" click 1
sleep 2
xdotool mousemove 1 1
[[ $(xdotool getactivewindow) == "$win" ]]
a=$(read_color)
xdotool key bracketright sleep .5
b=$(read_color)
echo "Tabs $a $b"
[[ "$a $b" == '#0B0203FF #160203FF' || "$a $b" == '#160203FF #0B0203FF' ]]
xdotool key ctrl+shift+Tab sleep .5
[[ "$(read_color)" == "$a" ]]


# Exercise the custom title bar, including the three 46px buttons on the right.
window_size() { xdotool getwindowgeometry "$win" | awk '/Geometry:/ {print $2}'; }
window_position() { xdotool getwindowgeometry "$win" | awk '/Position:/ {print $2}'; }
click_control() {
    local w
    w=$(window_size)
    xdotool mousemove --window "$win" "$((${w%x*}-$1))" 17 click 1 sleep .4
}
double_click_title() {
    xdotool mousemove --window "$win" 380 17 sleep .2 click --repeat 2 --delay 100 1 sleep .8
}
normal=$(window_size)
screen=$(xdotool getdisplaygeometry | tr ' ' x)
position=$(window_position)
xdotool mousemove --window "$win" 300 17 mousedown 1 sleep .1 \
    mousemove_relative 20 10 sleep .2 mousemove_relative 20 10 sleep .2 mouseup 1 sleep .3
[[ $(window_position) != "$position" && $(window_size) == "$normal" ]]
double_click_title
[[ $(window_size) == "$screen" ]]
double_click_title
[[ $(window_size) == "$normal" ]]
click_control 69
[[ $(window_size) == "$screen" ]]
click_control 69
[[ $(window_size) == "$normal" ]]
click_control 115
if xdotool search --onlyvisible --name '^Pixel Viewer$' | grep -qx "$win"; then
    echo 'Minimize did not hide the window' >&2
    exit 1
fi
timeout 8 xdotool windowmap --sync "$win"
click_control 23
timeout 10 tail --pid="$pid" -f /dev/null
wait "$pid"
echo 'Linux desktop checks OK including title drag, double-click and window controls'

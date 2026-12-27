#!/usr/bin/env bash
# Use an offline Ubuntu image with the required runtimes and desktop test tools.
set -euo pipefail
cd "$(dirname "$0")/.."
deb=${1:?Pass a DEB path}
image=${2:?Pass an Ubuntu test image}
other=${3:-}
test -f "$deb"
cid=$(docker run -d --rm --network none --shm-size=512m -w /work "$image" sleep infinity)
trap 'docker stop -t 1 "$cid" >/dev/null' EXIT
docker cp tests/gtk.sh "$cid":/work/
docker exec "$cid" getconf GNU_LIBC_VERSION

install_and_test() {
    local file=$1 mode=standalone
    if [[ $(docker exec "$cid" dpkg-deb -f "$file" Depends) == *libwebkit2gtk* ]]; then
        mode=light
    fi
    test "$(docker exec "$cid" dpkg-deb -f "$file" Package)" = pixel-viewer
    docker exec "$cid" apt-get -y install --reinstall "$file"
    docker exec "$cid" bash -ec '
        app=/opt/pixel-viewer
        entry=/usr/share/applications/pixel-viewer.desktop
        test "$(dpkg-query -W -f="\${Status}" pixel-viewer)" = "install ok installed"
        test "$(grep -lFx "Name=Pixel Viewer" /usr/share/applications/*.desktop)" = "$entry"
        grep -Fx "Exec=$app/pixel-viewer" "$entry"
        grep -Fx "Icon=$app/pixel-viewer.png" "$entry"
        test -x "$app/pixel-viewer"
        test -s "$app/pixel-viewer.png"
        if [[ $1 == standalone ]]; then
            test -u "$app/chrome-sandbox"
            test -s "$app/resources/app/PixelViewer.html"
            test ! -e "$app/PixelViewer.html"
        else
            test -s "$app/PixelViewer.html"
            test ! -e "$app/chrome-sandbox"
            test ! -e "$app/resources"
        fi
    ' bash "$mode"
    # Nested sandbox namespaces are unavailable in the disposable test container.
    docker exec -e WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1 -e WEBKIT_DISABLE_COMPOSITING_MODE=1 \
        "$cid" xvfb-run -a -s '-screen 0 1680x1100x24' dbus-run-session bash gtk.sh "$mode"
}

docker cp "$deb" "$cid":/tmp/pixel.deb
install_and_test /tmp/pixel.deb
if [[ -n $other ]]; then
    docker cp "$other" "$cid":/tmp/other.deb
    test "$(docker exec "$cid" dpkg-deb -f /tmp/pixel.deb Package Version Architecture)" = \
         "$(docker exec "$cid" dpkg-deb -f /tmp/other.deb Package Version Architecture)"
    test "$(docker exec "$cid" dpkg-deb -f /tmp/pixel.deb Depends)" != \
         "$(docker exec "$cid" dpkg-deb -f /tmp/other.deb Depends)"
    install_and_test /tmp/other.deb
    install_and_test /tmp/pixel.deb
fi
docker exec "$cid" dpkg --purge pixel-viewer
docker exec "$cid" test ! -e /opt/pixel-viewer
docker exec "$cid" test ! -e /usr/share/applications/pixel-viewer.desktop

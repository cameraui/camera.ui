# @camera.ui/ui

The camera.ui UI. See [camera.ui](https://github.com/cameraui/camera.ui) for documentation.

## Camview grids

In Camview, choose **New view**, then select **64 cameras** for an 8 × 8 grid or **Custom grid** to choose 1–8 rows and columns. Use the slot selectors to assign cameras. Selecting an already assigned camera swaps the two slots. Select **Empty slot** to remove a camera, then choose **Save** to keep the layout and assignments. Reducing the grid removes assignments beyond its new capacity when you save. Existing presets still support drag and drop.

Wide screens show the configured grid. Narrow screens display up to two columns in slot order, with vertical scrolling. Empty tiles never start a stream.

The 64-camera preset and custom grids start with low-resolution streams and default to activity mode. Use Camview’s resolution and activity controls to change that behavior. Live playback capacity depends on the server, camera substreams, browser decoding resources, and network bandwidth.

---

_Part of camera.ui, the local-first camera and NVR platform._

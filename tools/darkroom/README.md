# 潮汐版第四幕

`tide.cpp` 是为本站编写的海岸场景渲染器。月光、云层、灯塔、礁石、海面、泡沫和水雾均由程序生成。视频不含第三方影像、音轨或外部贴图。

## 场景

相机在海平面上方 6.5 米，朝向远海。每帧重新计算海面高度、波峰遮挡、反射方向和泡沫位置。涌浪进入浅水后，波峰变陡，浪尖的水滴沿切线飞出。近岸的水面上升速度、浪高和岩壁高度共同决定飞沫的发射时刻与初速度。较大的水滴按重力回落，雾滴随风漂移。潮水落下后，岩壁上的水层按刚才的来水高度和停留时间消退。

海面采用多方向波浪叠加的高度场模型。近岸冲击、泡沫和回流用近似模型计算。灯塔和月亮的位置固定，灯束旋转，月光随云层和海面的变化而改变。所有运动共享 12 秒的周期。首帧取在海浪撞上左侧礁石时，竖屏用 `object-position: 11% 50%` 可同时保留灯塔与主要拍岸区域。

## 重新渲染

需要支持 C++17 和 OpenMP 的 GCC，以及包含 libx264 和 libwebp 的 FFmpeg。从 `tide.cpp` 所在目录执行以下命令，输出 1920 × 1080、24 帧每秒、共 288 帧的静音视频和同一首帧的网页封面。画面第 175 帧起播，第 463 帧对应下一循环的起点，编码时只保留到第 462 帧。

```sh
g++ -std=c++17 -march=native -O3 -ffast-math -fopenmp tide.cpp -o tide
OMP_NUM_THREADS=3 ./tide 1920 175 463 24 | \
  ffmpeg -f rawvideo -pixel_format rgb24 -video_size 1920x1080 -framerate 24 -i - \
    -vf 'gblur=sigma=0.69,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p' \
    -colorspace bt709 -color_primaries bt709 -color_trc bt709 -an \
    -c:v libx264 -threads 2 -preset medium -crf 17 -maxrate 8300k -bufsize 10500k \
    -g 96 -movflags +faststart film.mp4
OMP_NUM_THREADS=3 ./tide 1920 175 176 24 | \
  ffmpeg -f rawvideo -pixel_format rgb24 -video_size 1920x1080 -framerate 24 -i - \
    -frames:v 1 -vf 'gblur=sigma=0.69' -quality 92 film.webp
```

确认输出后，将本目录下的 `film.mp4` 和 `film.webp` 一起复制到仓库根目录的 `stage/` 中。访问网站无需编译渲染器。

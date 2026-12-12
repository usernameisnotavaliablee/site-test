# 花序版第四幕

每株花都在三维空间内建模，按深度进行透视投影。风场根据花的空间位置产生相位差，同一阵风同时驱动茎、花头和瓣尖。主花的八片舌状花采用曲面网格，花心按黄金角排列。逐株计算景深和前后遮挡，离焦的背景花和前景花也会随风摆动。

程序直接计算每帧的几何与光照。场景不依赖外部贴图、实拍素材或音轨。时间参数按 10 秒循环，24 帧每秒，输出 1920 × 1080 的 240 帧。

## 重新渲染

需要支持 C++17 和 OpenMP 的 GCC，以及支持 libx264 和 libwebp 的 FFmpeg。进入本目录后运行以下命令。

```sh
g++ -std=c++17 -O3 -ffast-math -march=native -fopenmp flowers.cpp -o flowers
OMP_NUM_THREADS=2 ./flowers 0 240 1920 | \
  ffmpeg -f rawvideo -pix_fmt rgb24 -s 1920x1080 -framerate 24 -i - \
    -vf 'scale=out_color_matrix=bt709,format=yuv420p' -c:v libx264 \
    -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
    -preset fast -crf 16 -threads 2 -g 48 -an -movflags +faststart film.mp4
ffmpeg -i film.mp4 -frames:v 1 -q:v 92 film.webp
```

渲染器的三个参数依次为起始帧、帧数和画面宽度。宽度取 128 到 4096 之间的 32 的整数倍。默认参数可生成完整循环。

确认输出后，将本目录下的 `film.mp4` 和 `film.webp` 一起复制到仓库根目录的 `stage/` 中。访问网站无需编译渲染器。

#pragma once
#include "frame.hpp"
// 可分离盒式滤波。对预乘的颜色和覆盖率一起处理，避免虚焦边界出现黑边。
template <class T> void blur(vector<T> &src, int w, int h, float size, int passes = 2) {
  int r = roundf(size);
  if (!r)
    return;
  vector<T> tmp(w * h);
  float k = 1.f / (2 * r + 1);
  for (int pass = 0; pass < passes; pass++) {
    for (int y = 0; y < h; y++) {
      T *p = src.data() + y * w;
      T *q = tmp.data() + y * w;
      T s = p[0] * float(r + 1);
      for (int i = 1; i <= r; i++)
        s = s + p[min(i, w - 1)];
      for (int x = 0; x < w; x++) {
        q[x] = s * k;
        s = s + p[min(x + r + 1, w - 1)] - p[max(x - r, 0)];
      }
    }
    vector<T> sum(w);
    for (int x = 0; x < w; x++) {
      sum[x] = tmp[x] * float(r + 1);
      for (int y = 1; y <= r; y++)
        sum[x] = sum[x] + tmp[min(y, h - 1) * w + x];
    }
    for (int y = 0; y < h; y++) {
      int a = min(y + r + 1, h - 1) * w, b = max(y - r, 0) * w;
      for (int x = 0; x < w; x++) {
        src[y * w + x] = sum[x] * k;
        sum[x] = sum[x] + tmp[a + x] - tmp[b + x];
      }
    }
  }
}
// 将高亮光源散射回镜头。小半径使灯具发光，大半径形成灯光周围的光晕。
void halo(float strength) {
  int w = W / 4, h = H / 4;
  vector<V> bloom(w * h);
  for (int j = 0; j < h; j++)
    for (int i = 0; i < w; i++) {
      V s;
      for (int y = 0; y < 4; y++)
        for (int x = 0; x < 4; x++) {
          V c = frame[(j * 4 + y) * W + i * 4 + x];
          s += c * sat((c.x + c.y + c.z - 155) * .003f);
        }
      bloom[j * w + i] = s * (strength / 16);
    }
  for (float radius : {1.1f, 4.5f, 17.f}) {
    blur(bloom, w, h, radius * scale);
    for (int y = 0; y < H; y++)
      for (int x = 0; x < W; x++) {
        float u = max(0.f, (x - 1.5f) * .25f), v = max(0.f, (y - 1.5f) * .25f);
        int l = min(w - 2, int(u)), k = min(h - 2, int(v));
        V *p = bloom.data() + k * w + l;
        frame[y * W + x] += mix(mix(p[0], p[1], u - l), mix(p[w], p[w + 1], u - l), v - k);
      }
  }
}

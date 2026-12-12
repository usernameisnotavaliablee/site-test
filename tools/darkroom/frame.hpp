#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <vector>
using namespace std;

constexpr float tau = 6.28318530718f;
inline float sat(float x) { return clamp(x, 0.f, 1.f); }
template <class T> T mix(T a, T b, float u) { return a + (b - a) * u; }
inline float smooth(float x) { return x * x * (3 - 2 * x); }
inline float step(float a, float b, float x) { return smooth(sat((x - a) / (b - a))); }
inline float sq(float x) { return x * x; }
inline float fract(float x) { return x - floorf(x); }
struct V {
  float x = 0, y = 0, z = 0;
  V operator+(V b) const { return {x + b.x, y + b.y, z + b.z}; }
  V operator-(V b) const { return {x - b.x, y - b.y, z - b.z}; }
  V operator*(float k) const { return {x * k, y * k, z * k}; }
  V operator*(V b) const { return {x * b.x, y * b.y, z * b.z}; }
  V &operator+=(V b) { return *this = *this + b; }
};
float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
V unit(V a) { return a * (1 / sqrtf(max(1e-10f, dot(a, a)))); }
V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
uint32_t hash32(uint32_t x) {
  x ^= x >> 16;
  x *= 0x7feb352d;
  x ^= x >> 15;
  x *= 0x846ca68b;
  x ^= x >> 16;
  return x;
}
float rnd(uint32_t seed) { return (hash32(seed) >> 8) * (1.f / 16777216.f); }
struct Random {
  uint32_t n;
  float operator()() { return rnd(n++); }
  float range(float a, float b) { return mix(a, b, (*this)()); }
};
float noise(float x, float y, int seed, int period = 0) {
  int i = int(floorf(x)), j = int(floorf(y)), k = i + 1;
  float u = smooth(x - i), v = smooth(y - j);
  if (period) {
    i = (i % period + period) % period;
    k = (i + 1) % period;
  }
  uint32_t m = uint32_t(j) * 3571u + seed * 2549u;
  return mix(mix(rnd(m + i), rnd(m + k), u), mix(rnd(m + 3571 + i), rnd(m + 3571 + k), u), v);
}
float fbm(float x, float y, int seed, int oct = 7, float gain = .55f, int period = 0) {
  float a = 1, f = 0;
  for (int i = 0; i < oct; i++) {
    f += a * (noise(x, y, seed + i * 19, period) - .5f);
    x *= 2;
    y *= 2;
    period *= 2;
    a *= gain;
  }
  return f;
}
// 以 1920 × 1080 为设计画幅，输出连续 RGB24 帧，交给 FFmpeg 编码。
int W = 1920, H = 1080;
float scale = 1;
vector<V> frame;
vector<unsigned char> pixels;
void writeFrame() {
  for (int i = 0; i < W * H; i++) {
    V p = frame[i];
    float d = rnd(i) + .02f;
    pixels[3 * i] = clamp(p.x + d, 0.f, 255.f);
    pixels[3 * i + 1] = clamp(p.y + d, 0.f, 255.f);
    pixels[3 * i + 2] = clamp(p.z + d, 0.f, 255.f);
  }
  if (fwrite(pixels.data(), pixels.size(), 1, stdout) != 1)
    exit(1);
}
void prepare();
void draw(float phase);
int main(int argc, char **argv) {
  int start = argc > 1 ? atoi(argv[1]) : 0;
  int count = argc > 2 ? atoi(argv[2]) : 240;
  if (argc > 3) {
    W = atoi(argv[3]);
    if (W < 128 || W > 4096 || W % 32 != 0)
      return 1;
    H = W * 9 / 16;
    scale = W / 1920.f;
  }
  frame.resize(W * H);
  pixels.resize(W * H * 3);
  prepare();
  for (int i = 0; i < count; i++) {
    if (i % 24 == 0)
      fprintf(stderr, "frame %d\n", start + i);
    draw(fract((start + i) / 240.f));
    writeFrame();
  }
}

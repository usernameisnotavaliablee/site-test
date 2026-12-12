// Moonrise • 高度场海岸渲染器。坐标以米为单位，x 向右、z 向远方、y 向上。
// 12 秒周期。输出无头 rgb24 帧流，参数为画宽、起始帧、结束帧（不含）、帧率。
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <vector>
using namespace std;
using u32 = uint32_t;
constexpr float PI = 3.141592653589793f, TAU = 2 * PI, PERIOD = 12.f;
inline float clamp01(float f) {
  return max(0.f, min(1.f, f));
}
inline float sat(float a, float b, float x) {
  return clamp01((x - a) / (b - a));
}
inline float sm(float a, float b, float x) {
  float s = sat(a, b, x);
  return s * s * (3 - 2 * s);
}
inline float sq(float f) {
  return f * f;
}
inline float mix(float a, float b, float t) {
  return a + (b - a) * t;
}
inline float fract(float f) {
  return f - floorf(f);
}
inline float norm2(float x, float y) {
  return sqrtf(x * x + y * y);
}

struct Vec {
  float x, y, z;
  Vec operator+(Vec b) const { return {x + b.x, y + b.y, z + b.z}; }
  Vec operator-(Vec b) const { return {x - b.x, y - b.y, z - b.z}; }
  Vec operator*(float k) const { return {x * k, y * k, z * k}; }
  Vec operator*(Vec b) const { return {x * b.x, y * b.y, z * b.z}; }
  Vec &operator+=(Vec b) { return *this = *this + b; }
};
inline Vec mix(Vec a, Vec b, float f) {
  return a + (b - a) * f;
}
inline float dot(Vec a, Vec b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}
inline Vec unit(Vec a) {
  return a * (1.f / sqrtf(dot(a, a) + 1e-10f));
}

inline u32 hash1(u32 a) {
  a ^= a >> 16;
  a *= 0x7feb352du;
  a ^= a >> 15;
  a *= 0x846ca68bu;
  a ^= a >> 16;
  return a;
}
inline float random01(u32 a) {
  return float(hash1(a) >> 8) * 0x1p-24f;
}
struct Rng {
  u32 seed;
  float r() { return random01(++seed); }
  float n() { return r() + r() + r() - 1.5f; }
};

// 双线性和三次平滑插值。纹理两端相接，所有纹理宽度均为 2 的整数次幂。
template <int N>
struct Tex {
  static constexpr int mask = N - 1;
  float data[N][N];
  float sample(float x, float y) const {
    const float u = floorf(x), v = floorf(y), a = x - u, b = y - v;
    const int i = int(u) & mask, j = int(v) & mask, k = (i + 1) & mask, l = (j + 1) & mask;
    return mix(mix(data[j][i], data[j][k], a), mix(data[l][i], data[l][k], a), b);
  }
  float smooth(float x, float y, int wrap = mask) const {
    const float u = floorf(x), v = floorf(y), a = sm(0, 1, x - u), b = sm(0, 1, y - v);
    const int i = int(u) & wrap, j = int(v) & wrap, k = (i + 1) & wrap, l = (j + 1) & wrap;
    return mix(mix(data[j][i], data[j][k], a), mix(data[l][i], data[l][k], a), b);
  }
};

Tex<1024> noise;
Tex<2048> turbulent, lace, ripples;
Tex<2048> clouds;
constexpr int S = 8192;
float sine[S], peak[S], crest[S];
inline int phase(float t) {
  return int((t + 512.f) * S) & (S - 1);
}
inline float sin1(float t) {
  return sine[phase(t)];
}
inline float cos1(float t) {
  return sine[(phase(t) + S / 4) & (S - 1)];
}

float fb(float x, float y, int n, float decay = .55f) {
  float f = 0, w = 1;
  for (int octave = 0; octave < n; octave++) {
    f += w * noise.smooth(x, y);
    float t = x;
    x = 1.685f * x + 1.131f * y;
    y = 1.685f * y - 1.131f * t;
    w *= decay;
  }
  return f;
}

float tile(float x, float y, int period = 8, int n = 7, float decay = .57f) {
  float f = 0, w = 1;
  for (int i = 0; i < n; i++, period *= 2) {
    f += w * noise.smooth(x * period + 473.f, y * period + 177.f, min(1023, period - 1));
    w *= decay;
  }
  return f;
}

// 预计算陡峭的波峰、扭曲噪声及细泡纹理。
void makeMaps() {
  for (int i = 0; i < S; i++) {
    const float a = i * TAU / S;
    sine[i] = sinf(a);
    const float theta = a + .62f * sinf(a) - .18f * cosf(a);
    peak[i] = cosf(theta) + .25f;
    crest[i] = cosf(theta + .37f);
  }
  for (int y = 0; y < 1024; y++)
    for (int x = 0; x < 1024; x++)
      noise.data[y][x] = 2 * random01(y * 1024 + x) - 1;
#pragma omp parallel for schedule(static)
  for (int j = 0; j < 2048; j++)
    for (int i = 0; i < 2048; i++) {
      float x = i / 2048.f, y = j / 2048.f;
      float a = tile(x, y, 8, 6, .53f), b = tile(y + .127f, x + .291f, 8, 6, .53f);
      float u = x + .039f * a, v = y + .039f * b;
      float c = tile(u, v, 16, 6, .59f), d = tile(v + .6f, u, 32, 6, .58f);
      turbulent.data[j][i] = c;
      lace.data[j][i] =
          .40f * c + .23f * d + .22f * a + .44f * expf(-8.f * fabsf(d)) + .28f * expf(-21.f * fabsf(c));
      ripples.data[j][i] = tile(x, y, 32, 6, .49f);
      clouds.data[j][i] = tile(x + .011f * b, y - .014f * a, 4, 9, .63f);
    }
}

int W, H;
float F, hor;
constexpr float eye = 6.5f;
const float moonX = .695f, moonY = .113f;
const Vec moon = unit({.25f, .300f, 1.f});
struct Pixel {
  Vec c;
  float z;
};
vector<Pixel> img, rock;
Pixel &pix(int x, int y) {
  return img[y * W + x];
}
inline float px(float x, float z) {
  return W * .5f + F * x / z;
}
inline float py(float y, float z) {
  return hor + F * (eye - y) / z;
}
const Vec fog = {38, 60, 73};
const Vec foam = {158, 195, 203};
const Vec silver = {216, 232, 226};
const Vec black = {4, 9, 13};
const Vec rgb0 = {0, 0, 0};

// t 为周期内的时间比例。云层平流在两个相差一个周期的纹理间平滑衔接。
void sky(float t) {
  fill(img.begin(), img.end(), Pixel{rgb0, 1e6f});
#pragma omp parallel for schedule(dynamic, 16)
  for (int y = 0; y < int(hor + 6); y++)
    for (int x = 0; x < W; x++) {
      float s = (x + .5f) / W, v = (y + .5f) / H;
      float h = max(0.f, .527f - v), dx = s - .5f;
      float cyc = sin1(t), cyy = cos1(t);
      float sx = (dx * .8f + .013f * cyc) / (.31f + h), sy = 1.f / (.31f + h) - 2.13f;
      float d = norm2((s - moonX) * W / H, v - moonY);
      const auto cloud = [=](float q, float p, float w) {
        return mix(clouds.sample(q + p * t, w), clouds.sample(q + p * (t - 1), w), sm(.06f, .94f, t));
      };
      float cc = cloud(sx * 1480.f + 841.f, -300, sy * 1046.f + 711.f);
      float n = cloud(sx * 1402.f + 191, -410, sy * 919.f + 207.f + cyy * 13);
      float m = cloud(sx * 3862.f + 1201, -471, sy * 1947.f + 1070.f + cyc * 13);
      float storm = clamp01(.56f + .48f * n + .24f * cc + .21f * m);
      float gap = sm(.075f, .38f, d);
      float back = sm(-.49f, .77f, cc);
      float halo = .14f / (.06f + d);
      float shaft = cloud(391.f * (s - moonX) / max(.1f, v - moonY + .05f), -88, 21.f);
      float beams = expf(-sq((s - moonX + .21f * (v - moonY)) / .22f)) * (.52f + .27f * shaft);
      Vec base =
          Vec{11, 22, 31} + Vec{9, 17, 22} * expf(-h * 5) + Vec{6, 11, 14} * (cc * .36f + n * .23f);
      base += Vec{18, 32, 39} * (halo * (1.f - .55f * back));
      base += Vec{39, 56, 61} * (beams * sm(-.04f, .13f, v - moonY));
      float rim = sm(.13f, .62f, storm) * (1.f - sm(.61f, .99f, storm));
      base += Vec{38, 44, 47} * (halo * rim * (.35f + .65f * sm(.35f, .08f, d)));
      base = mix(base, Vec{8, 14, 20} + Vec{10, 16, 23} * (.25f + .27f * cc + .18f * m),
                 sm(.36f, .91f, storm) * (.54f + .38f * gap));
      base = mix(base, Vec{26, 41, 53}, .53f * expf(-h * 20.f));
      base += Vec{97, 99, 92} * (expf(-d * 27.f) * (1.f - storm * .68f));
      base += Vec{247, 231, 195} * (sm(.0135f, .009f, d) * (1.f - storm * .76f));
      base += fog * (expf(-h * 10.f) * (.26f + .17f * m + .07f * shaft));
      base = mix(base, Vec{20, 35, 45} + Vec{19, 24, 24} * expf(-sq((s - moonX) / .186f)),
                 sm(.034f, -.01f, h) * .81f);
      if (y > hor)
        base = Vec{25, 44, 54};
      pix(x, y) = {base, 1e6f};
    }
}

// 岩体参数依次为中心 x、z 坐标，峰高，两条半轴长与整体倾角。
struct Island {
  float x, z, h, w, r, pitch;
};
constexpr Island islands[] = {
    {-120, 177, 39, 43, 36, .11},   {-84, 162, 37, 34, 23, .10},     {-79, 155, 44, 23, 23, .09},
    {-65, 157, 30, 16, 19, .1},     {-55, 135, 15, 14, 24, .24},     {-31, 93, 4.1, 6.1, 11, .2},
    {-22, 83, 2.1, 4, 4, .08},      {-39, 63, 11, 12, 16, .23},      {-29, 52, 5.1, 9, 12, .21},
    {-23, 47, 4.2, 6.1, 8, .10},    {-14, 36, 3.85, 5.4, 6.8, .21},  {-10.4, 30, 3.7, 4.25, 4.75, .18},
    {-7.2, 28, 1.7, 2.7, 3, .32},   {-5.6, 25, .87, 1.6, 1.4, -.12}, {-11.2, 22, 3.8, 3.9, 4.3, .32},
    {-9.2, 21, 2.9, 3.8, 3.5, .07}, {-7, 18, 2.1, 3.5, 2, .14},      {-4, 19, 1.44, 2.1, 2.5, .33},
    {-2.8, 17, .65, 2.9, 2, .40},   {.2, 18, .08, 1.8, 1.6, .26}};

float geology(float x, float z) {
  float h = -100;
  for (const Island &p : islands) {
    float dx = (x - p.x) / p.w, dz = (z - p.z) / p.r;
    float r = dx * dx + dz * dz;
    float edge = .63f * r * r + .51f * r + .24f * fabsf(dx - .78f * dz);
    h = max(h, p.h - (p.h + 1.6f) * (edge + p.pitch * dx));
  }
  if (h < -3)
    return h;
  float k = z * .027f;
  float v = 37.f * logf(z);
  float n = fb(x / k * .41f + 4, v * .37f, 7, .56f);
  float m = fb(x / k * .96f, v * .76f, 5, .58f);
  return h + k * (.74f * n + .36f * m - .28f * fabsf(m * 1.42f + n));
}

// 从近到远采样地形并保存每列可见的岩面深度，供海面和水滴做遮挡测试。
void makeRocks() {
  rock.assign(W * H, Pixel{rgb0, 1e6f});
#pragma omp parallel for schedule(dynamic, 8)
  for (int x = 0; x < int(W * .57f); x++) {
    float dir = (x + .5f - W * .5f) / F;
    int y0 = H;
    for (float z = 12.f; z < 218; z += z / (F * 2.0f)) {
      float xr = dir * z;
      float a = geology(xr, z);
      int y1 = max(0, int(ceilf(py(a, z) - .5f)));
      if (y1 >= y0)
        continue;
      const float e = z / (F * .86f);
      float ax = geology(xr + e, z) - geology(xr - e, z), az = geology(xr, z + e) - geology(xr, z - e);
      Vec norm = unit({-ax, 2 * e, -az}), toEye = unit({-xr, eye - a, -z});
      float n = fb(xr * 1.4f, z * .81f, 4, .53f);
      float v = clamp01(.23f * norm.y + .58f * dot(norm, moon) + .15f * norm.x + .21f);
      float grit = .59f + .38f * n + .2f * noise.sample(xr / e, z / e);
      float geologyTone = .63f + .23f * fb(xr * .22f, z * .38f, 5);
      float rim = powf(clamp01(1.f - dot(norm, toEye)), 5.f);
      float spec = powf(clamp01(dot(norm, unit(moon + toEye))), 25.f);
      Vec c = Vec{4, 7, 10} + Vec{17, 22, 26} * (max(0.f, grit) * v + v * v * geologyTone);
      c += Vec{104, 134, 147} *
           ((spec * .62f + rim * v * .32f) * (.20f + sm(8.f, 0.f, a) * .8f) * max(.21f, grit));
      c = mix(c, Vec{21, 33, 45}, clamp01((z - 12.f) * .0027f));
      for (int y = y1; y < y0; y++) {
        float cut = fb((x - y * .3f) / 47.f, (y + x * .8f) / 12.f, 5, .61f);
        float strata = .75f + .22f * cut + .12f * noise.sample(x, y);
        rock[y * W + x] = {mix(black * .74f, c, strata), z};
      }
      y0 = y1;
    }
  }
}

void land(float t) {
  for (int i = 0; i < W * H; i++)
    if (rock[i].z < 1e5f)
      img[i] = rock[i];
  const float lx = .112f;
  int mx = int(lx * W), y0 = H;
  for (int xx = mx - 2; xx < mx + 3; xx++) {
    int y = 0;
    while (y < H && rock[y * W + xx].z > 1e4f)
      y++;
    y0 = min(y0, y);
  }
  float my = y0 - .025f * H;
  const float cone = sin1(t), fi = cos1(t), vis = .42f + .58f * fi;
  for (int y = max(0, int(my - .14f * H)); y < min(H, int(my + .14f * H)); y++)
    for (int x = 0; x < W * .63f; x++) {
      float dx = (x - mx) / float(H), dy = (y - my) / float(H);
      float r = norm2(dx, dy);
      auto &p = pix(x, y).c;
      float w = .0034f + .11f * max(0.f, dy);
      if (dy > .023f && dy < .077f && fabsf(dx) < .007f + .47f * (dy - .023f) && pix(x, y).z > 500)
        p = Vec{9, 16, 21} * (.94f + .32f * noise.sample(x, y));
      if (dy < .029f && dy > .004f && fabsf(dx) < w)
        p = Vec{15, 23, 30} + Vec{52, 54, 52} * sm(-w, w, dx);
      if (dy >= .024f && dy < .034f && fabsf(dx) < .008f)
        p = mix(p, Vec{12, 18, 23}, sm(.024f, .034f, dy));
      if (fabsf(dx - .001f) < .00087f && fabsf(dy - .016f) < .0018f)
        p = Vec{118, 117, 95};
      if (fabsf(dx) < .0055f && fabsf(dy) < .005f)
        p = Vec{31, 41, 45};
      if (fabsf(dx) < .006f && dy < -.005f + fabsf(dx) * .5f && dy > -.011f + fabsf(dx) * .65f)
        p = Vec{6, 16, 20};
      if (fabsf(dx) < .007f && fabsf(dy - .004f) < .0013f)
        p = Vec{10, 17, 19};
      if (fabsf(dx) < .0038f && fabsf(dy) < .0029f)
        p += Vec{125, 121, 109};
      float beam = sm(.59f * max(.01f, fabsf(cone)), 0, fabsf(dx)) *
                   sm(.004f + .13f * fabsf(dx), .0f, fabsf(dy - .025f * fabsf(dx)));
      beam *= .94f + .19f * turbulent.sample(103 * dx + 45 * cone, 212 * dy - 6 * fi);
      p += Vec{53, 58, 52} * (beam * (.56f + .43f * fi) * (dx * cone > 0 ? 1.f : .35f));
      p += Vec{249, 248, 215} *
           ((.52f + .72f * max(0.f, vis)) * expf(-r * 145.f) + expf(-r * 44.f) * .13f);
    }
}

// 波浪相位以周期为单位。主频服从深水色散曲线，进入浅水区后波峰变陡、拍岸并回流。
struct Sea {
  float h, shore, roll, c1, c2, flowX, flowZ;
};
struct Ripple {
  float kx, kz, cycles, theta, ampl;
};
constexpr Ripple wind[] = {{.10f, .037f, 5, .091f, .163f},    {-.038f, .167f, 6, .248f, .128f},
                           {.172f, .123f, 7, .325f, .095f},   {.229f, -.211f, 9, .08f, .073f},
                           {.318f, .207f, 9, .178f, .059f},   {.21f, .406f, 10, .672f, .055f},
                           {.584f, -.023f, 11, .255f, .037f}, {.654f, .337f, 13, .72f, .024f},
                           {.263f, .861f, 14, .13f, .019f},   {1.13f, .522f, 16, .042f, .012f}};

inline float shoreDistance(float x, float z) {
  return x + .346f * z - 1.97f - 3.83f * sm(29, 16, z) - 1.7f * cos1(z * .032f + .17f);
}

// 海面的几何高度和水平运动。每个分量在 12 秒内正好经过整数个周期。
inline Sea surface(float x, float z, float t) {
  float shore = shoreDistance(x, z);
  float shoal = sm(18, -1, shore);
  float edge = sm(0, 9, shore);
  float a = (x * .736f + z * .677f) / 25.0f + 3 * t - .36f + .043f * sin1(.017f * x - .038f * z + t);
  float b = (x * .512f + z * .859f) / 56.2f + 2 * t + .27f;
  float c = (x * .95f + z * .31f) / 14.04f + 4 * t + .59f + .019f * sin1(.064f * z - .013f * x - t);
  float d = (-.27f * x + .96f * z) / 9.0f + 5 * t + .623f;
  float e = (x * -.80f + z * .58f) / 18.5f + 3 * t + .27f;
  a += .031f * sin1(b) + .018f * sin1(c) + .013f * sin1(d);
  float c1 = crest[phase(a)], c2 = crest[phase(c)], r = cos1(e);
  float roll =
      .54f + .26f * sin1(.021f * z - .013f * x + t - .2f) + .18f * cos1(d) + .21f * sin1(c - .13f);
  float wave = peak[phase(a)] * (.81f + .58f * roll) + .48f * peak[phase(b)] + .35f * peak[phase(c)] +
               .18f * cos1(d);
  float k = sm(11.f, -.3f, shore);
  float runup = k * (.60f + .72f * r - .38f * cos1(e * 2 - .36f)) * sm(-12.f, -1.f, shore);
  float h = wave * (.64f + .36f * edge) + runup;
  float chop = 0;
  for (auto &r : wind)
    chop += r.ampl * cos1(r.kx * x + r.kz * z + r.cycles * t + r.theta);
  float energy = sm(1.35f, 3.71f, std::max(0.f, c1) * 2.1f + c2 * .61f + roll * .59f + shoal * 1.4f);
  float flowX = .84f * sin1(a) + .34f * sin1(b) + .19f * sin1(c) - .41f * sin1(e) * k;
  float flowZ = .58f * sin1(a) + .58f * sin1(b) - .17f * sin1(c) + .41f * sin1(e) * k;
  h += chop * (.55f + energy * .37f);
  h += .16f * energy * turbulent.sample((x + flowX) * 68.f, (z + flowZ) * 69.f);
  h += .16f * energy * turbulent.sample((z + flowZ) * 47.f, (x + flowX) * 58.f);
  return {h, shore, roll, c1, c2, flowX, flowZ};
}

// 用局部高度梯度构造法线，分别计算月面高光、天空反射和水体散射。
Vec water(float x, float z, float t, const Sea &a) {
  float e = clamp01(z / F) * 1.1f;
  float u = x + a.flowX, v = z + a.flowZ;
  float shore = sm(14.f, 0, a.shore);
  float surge = sm(7.f, -2.f, a.shore);
  float turbulentZone = clamp01(shore + sm(.57f, .95f, a.c1) * .53f);
  float micro = ripples.sample(u * 134, v * 174);
  float d1 = ripples.sample(u * 234.f, v * 268.f);
  float d2 = ripples.sample(v * 187.f + 7.f, u * 218.f + 4.f);
  float N = turbulent.sample(u * 65, v * 62);
  float M = turbulent.sample(v * 123.f + 39, u * 144.f + 23);
  float rough = .163f * sm(200.f, 20.f, z);
  float dx = (surface(x + e, z, t).h - a.h) / e + rough * d1;
  float dz = (surface(x, z + e, t).h - a.h) / e + rough * d2;
  Vec n = unit({-dx, 1, -dz}), view = unit({-x, eye - a.h, -z});
  float nv = clamp01(dot(n, view));
  Vec refl = n * (2 * nv) - view;
  float highlight = clamp01(dot(refl, moon));
  float side = sm(-.13f, .26f, refl.y);
  float bounce = sm(-.3f, .75f, dot(n, moon));
  float fresnel = .06f + .91f * powf(1.f - nv, 4.1f);
  float body = sm(-1.3f, 2.8f, a.h);
  Vec dark = Vec{3.3f, 8, 12} + Vec{4.3f, 15, 17} * (bounce * .54f + body * .41f + .08f * d1);
  Vec reflection = Vec{9, 22, 29} + Vec{17, 22, 26} * (.23f + .54f * side + .23f * highlight);
  float mood = sm(.67f, .996f, highlight);
  reflection += Vec{41, 56, 60} * (side * (.15f + .85f * mood) * sm(.95f, .17f, refl.y));
  float shadow = sm(.12f, .49f, px(x, z) / W + .09f * refl.x);
  reflection = reflection * (.29f + .71f * shadow);
  Vec c = mix(dark, reflection, clamp01(.24f * side + .80f * fresnel));
  float glitter =
      sm(.982f, 1.f, highlight) * .16f + powf(highlight, 250) * .42f + powf(highlight, 1750) * 1.9f;
  c += silver * ((.23f + .77f * fresnel) * (.18f + .82f * shadow) * glitter);
  // 水沫沿流体质点的水平轨迹移动。强风、近岸浅化和超过临界坡度的波峰都会产生白沫。
  float breaker = sm(.69f, 1.41f, a.c1 * .76f + .19f * a.c2 + .39f * a.roll + .25f * shore + .05f * N);
  float lips = sm(.82f, 1.21f, a.c1 + .47f * (a.roll - .6f) + .23f * N) * sm(.19f, .73f, a.roll);
  float residual = sm(-.32f, .83f, a.c1) * sm(-.71f, .29f, -a.flowX);
  float crestFoam = .53f * breaker + .71f * lips + .28f * residual;
  float nearFoam = .59f * shore + .32f * surge + .24f * surge * body;
  float texture = lace.sample(u * 93.f, v * 125.f) + .48f * lace.sample(v * 317.f, u * 257.f);
  float swirling = lace.sample(32.f * (u + .30f * N), 61.f * (v + .28f * M));
  float white = clamp01(
      nearFoam + crestFoam +
      (.34f * N + .17f * M + .37f * texture + .25f * swirling) * (.49f + .51f * turbulentZone) - .23f);
  float remnants = sm(.34f, .77f, texture + .24f * swirling + .24f * micro) *
                   (.05f + .29f * shore + .17f * residual);
  float frost =
      clamp01(sm(.13f, 1, white) * .79f + .11f * white + .09f * texture + .04f * d2 + remnants);
  float intensity = .34f + .22f * body + .27f * bounce + .19f * N + .11f * d1;
  c = mix(c, foam * (intensity * (.66f + .34f * shadow)), frost);
  float air = 1.f - expf(-.0124f * max(z - 29.f, 0.f));
  Vec haze = Vec{17, 31, 40} + Vec{18, 22, 22} * expf(-sq((x / z - .24f) / .22f)) + Vec{3, 5, 6} * M;
  return mix(c, haze, air * .997f);
}

// 每列沿视线由近及远，按投影足迹扩大步长。前方的浪峰会遮住后方水面。
void ocean(float t) {
#pragma omp parallel for schedule(dynamic, 16)
  for (int x = 0; x < W; x++) {
    float k = (x + .5f - W * .5f) / F;
    int last = H;
    float step = 1.f + 1.06f / F;
    for (float z = 10.5f; z < 460 && last > hor; z *= step + .0035f * sm(80, 290, z)) {
      float xr = k * z;
      Sea a = surface(xr, z, t);
      float sy = py(a.h, z);
      int top = int(ceilf(sy - .5f));
      if (top >= last)
        continue;
      Vec c = water(xr, z, t, a);
      for (int y = max(0, top); y < last; y++) {
        auto &p = pix(x, y);
        if (p.z > z)
          p = {c, z};
      }
      last = top;
    }
    for (int y = int(hor); y < last; y++)
      if (pix(x, y).z > 1000)
        pix(x, y) = {Vec{17, 31, 40} + Vec{18, 22, 22} * expf(-sq((k - .24f) / .22f)), 1100};
  }
}

// 沿海岸线逐点检测水舌与岩壁相遇的时刻，利用上升速度与岩壁高度决定反弹速度。
struct Droplet {
  Vec p, v;
  float birth, radius, opacity, life, lum;
  int type;
};
vector<Droplet> spray;
void emitSpray() {
  Rng rng{250401};
  for (float z = 17; z < 81; z += .106f) {
    float x = 2;
    while (x > -.61f * z && geology(x, z) < .32f)
      x -= .032f;
    if (x < -.59f * z)
      continue;
    float barrier = 0;
    for (float off = .22f; off < 2.3f; off += .245f)
      barrier = max(barrier, geology(x - off, z - .35f * off));
    float steep = sm(.42f, 3.5f, barrier);
    for (float a = 0; a < PERIOD - .001f; a += .06666667f) {
      float start = a + .06666667f * rng.r();
      float t = start / PERIOD;
      Sea local = surface(x + .12f, z, t), up = surface(x + 1.18f, z + .65f, t);
      float rise = (local.h - surface(x + .12f, z, t - .24f / PERIOD).h) / .24f;
      float energy =
          sm(.39f, 2.7f, rise) * sm(-.15f, 1.5f, up.h * .62f + local.h * .38f) * (.47f + .53f * steep);
      if (energy < .046f)
        continue;
      const int count = int(9.f + 43.f * energy);
      float jetX = rng.n() * 1.61f, jetZ = rng.n() * 1.57f, jetV = rng.n() * .82f;
      for (int i = 0; i < count; i++) {
        int type = i % 14 == 0 ? 0 : (i % 3 == 0 ? 1 : 2);
        float drag = type == 0 ? .66f : 1.f;
        Vec p = {x + .13f + .15f * rng.n(), local.h + .12f * rng.n(), z + .06f * rng.n()};
        float fountain = 1.65f + 8.9f * sqrtf(energy) + jetV;
        float speed = fountain * (.36f + .67f * rng.r());
        Vec v = {jetX + rng.n() * 2.13f + speed * .14f, speed * drag, jetZ + rng.n() * 2.75f - .57f};
        float radius = type == 0 ? .38f : (type == 1 ? .094f : .012f + .017f * rng.r());
        float life = type == 0 ? 1.49f : 1.7f;
        float opacity =
            (type == 0 ? .063f : (type == 1 ? .31f : .85f)) * sqrtf(energy) * (.37f + .63f * rng.r());
        spray.push_back(
            {p, v, start + .045f * rng.r(), radius, opacity, life, .67f + .32f * rng.r(), type});
      }
    }
  }
  // 离岸白浪的迎风面破碎，水滴沿波峰切线抛出，再落回水面。
  for (int i = 0; i < 760000; i++) {
    float x = -8.f + rng.r() * 49.f, z = 17.f + 66.f * sq(rng.r()), start = rng.r() * PERIOD;
    if (x > z * .65f)
      continue;
    Sea local = surface(x, z, start / PERIOD);
    float q = sm(.76f, 1.f, local.c1) * sm(.35f, .88f, local.roll);
    if (q < .2f)
      continue;
    for (int j = 0; j < 8; j++) {
      Vec p = {x + .13f * rng.n(), local.h + .04f * rng.n(), z + .16f * rng.n()};
      Vec v = {-3.7f + 1.3f * rng.n(), 1.4f + 2.35f * rng.n(), -2.45f + 1.3f * rng.n()};
      float opacity = q * (j ? .46f : .095f);
      spray.push_back({p, v, start + .03f * rng.r(), j ? .027f : .16f, opacity, .42f + .23f * rng.r(),
                       .84f, j ? 2 : 1});
    }
  }
}

// 按发射时刻计算三维弹道，重力加速度为 9.81 m/s²。较细的雾滴受风漂移。
void ballistic(float t) {
  const float sec = t * PERIOD;
  for (const auto &p : spray) {
    float age = sec - p.birth;
    if (age < 0)
      age += PERIOD;
    if (age > p.life)
      continue;
    float u = age / p.life;
    Vec pos = p.p + p.v * age;
    float size = p.radius;
    float alpha = sm(.0f, .06f, age) * sm(1.f, .24f, u) * p.opacity;
    if (p.type == 0) {
      pos.y -= 2.64f * age * age;
      pos.x -= 1.67f * age * age;
      size *= 1.f + u * .81f;
    } else {
      pos.y -= 4.905f * age * age;
      pos.x -= .47f * age * age;
      if (p.type == 1) {
        size *= 1.f + u;
        alpha *= sm(.81f, .0f, u);
      }
    }
    if (pos.y < -.7f || alpha < .001f)
      continue;
    float cx = px(pos.x, pos.z) - .5f, cy = py(pos.y, pos.z) - .5f;
    float fx = F / pos.z;
    float radius = max(.92f, fx * size);
    if (cx + radius < 1 || cx - radius >= W - 1 || cy + radius < 0 || cy - radius >= H - 1)
      continue;
    float inv = 1.f / (radius * radius);
    int x0 = max(0, int(cx - radius)), x1 = min(W - 1, int(cx + radius));
    int y0 = max(0, int(cy - radius)), y1 = min(H - 1, int(cy + radius));
    Vec c = foam * (p.lum * (.79f + .21f * sm(1, 5, pos.y)));
    for (int y = y0; y <= y1; y++) {
      const float a = 1.f - sq(cy - y) * inv;
      Pixel *row = &img[y * W];
      for (int x = x0; x <= x1; x++) {
        float q = a - sq(cx - x) * inv;
        if (q <= 0 || row[x].z < pos.z)
          continue;
        row[x].c = mix(row[x].c, c, q * q * alpha);
      }
    }
  }
}

// 岩壁上刚被潮水淹没的部分，按上一秒的来水高度、重力势能与岩体坡向计算薄水层。
void drainage(float t) {
#pragma omp parallel for schedule(dynamic, 8)
  for (int y = int(hor); y < H; y++)
    for (int x = 0; x < int(.53f * W); x++) {
      Pixel &p = pix(x, y);
      if (rock[y * W + x].z != p.z || p.z > 69.f)
        continue;
      float z = p.z, xr = (x + .5f - .5f * W) * z / F, yr = eye + (hor - y - .5f) * z / F;
      if (yr > 5.55f)
        continue;
      float h = surface(xr, z, t).h;
      float recent = -100, crested = -100;
      float strand = xr + .30f * z + .034f * turbulent.sample(51 * xr, z * 63) +
                     .037f * turbulent.sample(86 * yr + z * 50 + t * 2048, xr * 74.f);
      float gutter = lace.sample(strand * 92.f, yr * 12.f + z * 7.f);
      float speed = (yr + .09f * gutter) * 64.f + t * 2048.f;
      float flow = lace.sample(strand * 215.f, speed + z * 26.f);
      float rain = turbulent.sample(strand * 381.f, (yr + z) * 47.f + t * 2048.f);
      for (int j = 0; j <= 5; j++) {
        float dt = j * .215f;
        float head = surface(xr + 1.4f, z + .76f, t - dt / PERIOD).h;
        float run = head + sm(.3f, 2.8f, head) * 1.55f;
        float env = run - 3.94f * sq(dt - .26f);
        recent = max(recent, env);
        crested = max(crested, run);
      }
      float wetness = sm(-.36f, .41f, crested - yr + gutter * .5f);
      float intensity = clamp01(.48f + .67f * gutter + .37f * flow + .11f * rain);
      float layer = recent - yr + .38f * gutter + .26f * flow + .056f * rain;
      float front = sm(-.12f, .51f, layer);
      float edge = sm(.31f, -.04f, fabsf(yr - h));
      float strength = clamp01(front * (.16f + .47f * intensity) + edge * .21f);
      p.c += Vec{7, 14, 16} * (wetness * intensity);
      p.c = mix(p.c, foam * (.44f + .24f * intensity + .14f * rain), strength);
    }
}

// 低平的海雾和镜头边缘衰减。输出 sRGB 的 8 位像素。
void finish(float t) {
  vector<unsigned char> bytes(W * H * 3);
#pragma omp parallel for schedule(static)
  for (int y = 0; y < H; y++)
    for (int x = 0; x < W; x++) {
      auto &p = pix(x, y);
      float sx = (x + .5f) / W, v = (y + .5f) / H;
      float skyward = clamp01(1.16f - 1.32f * sq(sx - .52f) - .89f * sq(v - .52f));
      Vec rgb = p.c;
      float a = sm(68, 230, p.z);
      if (p.z > 68 && v > .36f && v < .70f) {
        float plume = turbulent.sample(sx * 246.f + 27.f * sin1(t), v * 1741.f + 11.f * cos1(t));
        float layer = expf(-sq((v - .526f - .006f * plume) / .057f));
        float volume = .63f + .11f * plume;
        Vec low = Vec{19, 33, 44} + Vec{21, 29, 31} * expf(-sq((sx - .687f) / .185f));
        rgb = mix(rgb, low, a * layer * volume);
      }
      float grain = (random01(y * W + x) - .5f) * 1.4f;
      rgb = rgb * (.75f + .24f * skyward) + Vec{grain, grain, grain};
      auto out = [](float value) {
        if (value > 214.f)
          value = 214.f + 41.f * (1 - expf(-(value - 214.f) / 41.f));
        return static_cast<unsigned char>(max(0.f, value + .5f));
      };
      int i = (y * W + x) * 3;
      bytes[i] = out(rgb.x);
      bytes[i + 1] = out(rgb.y);
      bytes[i + 2] = out(rgb.z);
    }
  fwrite(bytes.data(), 1, bytes.size(), stdout);
}

int main(int argc, char **argv) {
  if (argc != 5) {
    fprintf(stderr, "usage: tide width start end fps\n");
    return 1;
  }
  W = atoi(argv[1]);
  H = W * 9 / 16;
  int start = atoi(argv[2]), end = atoi(argv[3]), fps = atoi(argv[4]);
  if (W < 128 || W > 4096 || W % 32 || fps < 1 || start < 0 || start >= end)
    return 1;
  F = W * .78f;
  hor = H * .527f;
  img.resize(W * H);
  makeMaps();
  makeRocks();
  emitSpray();
  for (int i = start; i < end; i++) {
    float t = fract(i / (fps * PERIOD));
    sky(t);
    land(t);
    ocean(t);
    drainage(t);
    ballistic(t);
    finish(t);
    if (i % 12 == 0)
      fprintf(stderr, "%d / %d\n", i, end);
  }
}

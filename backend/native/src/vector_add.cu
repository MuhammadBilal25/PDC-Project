// Optional extension (5.2): CUDA vector addition.
// usage: vector_add <n> <threads_per_block>
// Only compiled when nvcc and an NVIDIA GPU are available.
#include <cstdio>
#include <cstdlib>
#include <cuda_runtime.h>

__global__ void add(const float *a, const float *b, float *c, int n) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;   // global thread index
    if (i < n) c[i] = a[i] + b[i];
}

int main(int argc, char **argv) {
    int n = argc > 1 ? atoi(argv[1]) : 1 << 20;
    int tpb = argc > 2 ? atoi(argv[2]) : 256;
    size_t bytes = sizeof(float) * n;
    float *a = (float *)malloc(bytes), *b = (float *)malloc(bytes), *c = (float *)malloc(bytes);
    for (int i = 0; i < n; i++) { a[i] = i; b[i] = 2 * i; }
    float *da, *db, *dc;
    cudaMalloc(&da, bytes); cudaMalloc(&db, bytes); cudaMalloc(&dc, bytes);
    cudaMemcpy(da, a, bytes, cudaMemcpyHostToDevice);
    cudaMemcpy(db, b, bytes, cudaMemcpyHostToDevice);
    int blocks = (n + tpb - 1) / tpb;
    cudaEvent_t s, e; cudaEventCreate(&s); cudaEventCreate(&e);
    cudaEventRecord(s);
    add<<<blocks, tpb>>>(da, db, dc, n);
    cudaEventRecord(e); cudaEventSynchronize(e);
    float ms; cudaEventElapsedTime(&ms, s, e);
    cudaMemcpy(c, dc, bytes, cudaMemcpyDeviceToHost);
    int ok = 1;
    for (int i = 0; i < n; i++) if (c[i] != 3.0f * i) { ok = 0; break; }
    printf("grid = %d blocks x %d threads, n = %d\n", blocks, tpb, n);
    printf("@@RESULT {\"time_ms\":%.4f,\"workers\":%d,\"correct\":%s}\n", ms, blocks * tpb, ok ? "true" : "false");
    return 0;
}

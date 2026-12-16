#include <metal_stdlib>
using namespace metal;

// Exact dispatch sizes. Each output has one writer, including empty tiles.
kernel void density(device const float4* atoms [[buffer(0)]],
                    device const uint* offsets [[buffer(1)]],
                    device const uint* ids [[buffer(2)]],
                    device float* field [[buffer(3)]],
                    constant uint& n [[buffer(4)]],
                    constant float& h [[buffer(5)]],
                    uint i [[thread_position_in_grid]]) {
    uint3 voxel = uint3(i % n, (i / n) % n, i / (n*n));
    uint3 tile = voxel / 8u;
    uint side = (n+7u)/8u;
    uint k = tile.x + side*(tile.y + side*tile.z);
    float sum = 0.0f;
    for (uint j=offsets[k]; j<offsets[k+1]; ++j) {
        float4 a = atoms[ids[j]];
        float3 d = float3(voxel)-a.xyz;
        float radius = 2.0f*a.w/h;
        float w = max(0.0f, 1.0f-dot(d,d)/(radius*radius));
        sum += (w*w)*(w*w);
    }
    field[i] = sum;
}

kernel void assemble(device const uint* offsets [[buffer(0)]],
                     device const uint* ids [[buffer(1)]],
                     device const float* contributions [[buffer(2)]],
                     device float* values [[buffer(3)]],
                     uint i [[thread_position_in_grid]]) {
    float sum = 0.0f;
    for (uint j=offsets[i]; j<offsets[i+1]; ++j) sum += contributions[ids[j]];
    values[i] = sum;
}

kernel void jacobi(device const uint* rows [[buffer(0)]],
                   device const uint* cols [[buffer(1)]],
                   device const float* values [[buffer(2)]],
                   device const float* rhs [[buffer(3)]],
                   device const float* prev [[buffer(4)]],
                   device float* next_x [[buffer(5)]],
                   uint i [[thread_position_in_grid]]) {
    float b = rhs[i], diag = 0.0f;
    for (uint j=rows[i]; j<rows[i+1]; ++j) {
        if (cols[j]==i) diag += values[j];
        else b -= values[j]*prev[cols[j]];
    }
    next_x[i] = b/diag;
}

kernel void advance(device float4* positions [[buffer(0)]],
                    device float4* velocities [[buffer(1)]],
                    device const float4* forces [[buffer(2)]],
                    constant float& dt [[buffer(3)]],
                    uint i [[thread_position_in_grid]]) {
    float4 p = positions[i], v = velocities[i];
    if (p.w == 0.0f) return;
    v.xyz += dt*p.w*forces[i].xyz;
    p.xyz += dt*v.xyz;
    positions[i] = p;
    velocities[i] = v;
}

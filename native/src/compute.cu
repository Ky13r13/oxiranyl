// Inputs and outputs use independent, contiguous arrays. Rendering never owns simulation state.
extern "C" __global__ void density(const float4 *atoms, float *field, int count, int n, float h) {
    int id = blockIdx.x * blockDim.x + threadIdx.x;
    if (id >= count) return;
    float4 a = atoms[id]; // position in grid coordinates, radius in angstroms
    float r = 2.f*a.w/h;
    for(int z=max(0,int(a.z-r)); z<=min(n-1,int(a.z+r)); ++z)
    for(int y=max(0,int(a.y-r)); y<=min(n-1,int(a.y+r)); ++y)
    for(int x=max(0,int(a.x-r)); x<=min(n-1,int(a.x+r)); ++x) {
        float dx=x-a.x,dy=y-a.y,dz=z-a.z;
        float w=1.f-(dx*dx+dy*dy+dz*dz)/(r*r);
        if(w>0) atomicAdd(&field[x+n*(y+n*z)],w*w*w*w);
    }
}

// Scatter local contributions into a precomputed CSR sparsity pattern.
extern "C" __global__ void assemble(const unsigned *slots,const float *local,float *values,unsigned count) {
    unsigned i=blockIdx.x*blockDim.x+threadIdx.x;
    if(i<count) atomicAdd(&values[slots[i]],local[i]);
}

extern "C" __global__ void jacobi(const unsigned *offset,const unsigned *column,const float *values,
    const float *rhs,const float *old_x,float *next_x,unsigned rows) {
    unsigned i=blockIdx.x*blockDim.x+threadIdx.x;
    if(i>=rows) return;
    float v=rhs[i], diag=0;
    for(unsigned j=offset[i];j<offset[i+1];++j) {
        if(column[j]==i) diag+=values[j];
        else v-=values[j]*old_x[column[j]];
    }
    next_x[i]=v/diag;
}

// Symplectic Euler. xyz = position, w = inverse mass. Force evaluation is separate.
extern "C" __global__ void advance(float4 *state, float4 *velocity, const float4 *force, float dt, unsigned count) {
    unsigned i=blockIdx.x*blockDim.x+threadIdx.x;
    if(i>=count) return;
    float4 p=state[i],v=velocity[i],f=force[i];
    if(p.w==0.f) return;
    v.x+=dt*p.w*f.x; v.y+=dt*p.w*f.y; v.z+=dt*p.w*f.z;
    p.x+=dt*v.x; p.y+=dt*v.y; p.z+=dt*v.z;
    state[i]=p; velocity[i]=v;
}

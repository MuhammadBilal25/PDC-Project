# ParallelLab native programs. The backend compiles on demand, but you can also
# build everything by hand:   make        (needs gcc, OpenMP, Open MPI)
CC      ?= gcc
MPICC   ?= mpicc
CFLAGS  ?= -O2 -Wall -fopenmp -pthread
LDLIBS  = -lm
SRC     = src
OUT     = build

SHARED  = seqpar sort race semaphore prodcons omp_demo matmul loadbal
MPI     = mpi_p2p mpi_collective mpi_ring mpi_deadlock mpi_matmul

all: $(addprefix $(OUT)/,$(SHARED) $(MPI))

$(OUT):
	mkdir -p $(OUT)

$(addprefix $(OUT)/,$(SHARED)): $(OUT)/%: $(SRC)/%.c $(SRC)/common.h | $(OUT)
	$(CC) $(CFLAGS) -o $@ $< $(LDLIBS)

$(addprefix $(OUT)/,$(MPI)): $(OUT)/%: $(SRC)/%.c $(SRC)/common.h | $(OUT)
	$(MPICC) -O2 -Wall -o $@ $< $(LDLIBS)

cuda: | $(OUT)
	nvcc -O2 -o $(OUT)/vector_add $(SRC)/vector_add.cu

clean:
	rm -rf $(OUT)

.PHONY: all clean cuda

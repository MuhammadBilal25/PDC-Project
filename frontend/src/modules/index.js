import { PthreadsModule, SeqVsParModule, ThreadsProcessesModule } from './basics'
import { MPIModule, P2PModule, CollectiveModule, RingModule, DeadlockModule } from './mpi'
import { OpenMPModule } from './openmp'
import { CudaModule, PerformanceModule } from './performance'
import { LoadBalanceModule, MatMulModule } from './scheduling'
import { SortingModule } from './sorting'
import { ProdConsModule, RaceModule, SyncModule } from './sync'

// The 16 core modules from the scope document (section 5.1) plus the optional GPU extension (5.2).
export const MODULES = [
  { id: 'seq-vs-par', num: 1, group: 'Foundations', title: 'Sequential vs. Parallel Execution', summary: 'Task decomposition, work distribution and result collection.', component: SeqVsParModule, tech: ['Pthreads'] },
  { id: 'threads-processes', num: 2, group: 'Foundations', title: 'Threads and Processes', summary: 'Worker identity, shared-memory vs distributed-memory execution.', component: ThreadsProcessesModule, tech: ['Pthreads', 'MPI'] },
  { id: 'sorting', num: 3, group: 'Algorithms', title: 'Parallel Sorting', summary: 'Sequential merge sort vs parallel merge sort: split, sort concurrently, merge.', component: SortingModule, tech: ['Pthreads', 'OpenMP'] },
  { id: 'race', num: 4, group: 'Synchronization', title: 'Race Conditions', summary: 'Unsynchronized shared-counter updates vs a synchronized version.', component: RaceModule, tech: ['Pthreads'] },
  { id: 'sync', num: 5, group: 'Synchronization', title: 'Synchronization: Mutexes and Semaphores', summary: 'Critical sections, lock/unlock, semaphore permits.', component: SyncModule, tech: ['Pthreads'] },
  { id: 'producer-consumer', num: 6, group: 'Synchronization', title: 'Producer–Consumer Problem', summary: 'Bounded buffer with buffer-full and buffer-empty conditions.', component: ProdConsModule, tech: ['Pthreads'] },
  { id: 'openmp', num: 7, group: 'Shared memory', title: 'OpenMP', summary: 'Parallel regions, parallel loops, reductions, static/dynamic/guided scheduling.', component: OpenMPModule, tech: ['OpenMP'] },
  { id: 'pthreads', num: 8, group: 'Shared memory', title: 'Pthreads', summary: 'Creating and joining threads, assigning work, sharing data.', component: PthreadsModule, tech: ['Pthreads'] },
  { id: 'mpi', num: 9, group: 'Distributed memory', title: 'MPI and Open MPI', summary: 'Ranks, communicators and message passing with Open MPI.', component: MPIModule, tech: ['Open MPI'] },
  { id: 'mpi-p2p', num: 10, group: 'Distributed memory', title: 'MPI Point-to-Point Communication', summary: 'Send/receive, message matching, blocking and non-blocking calls.', component: P2PModule, tech: ['Open MPI'] },
  { id: 'mpi-collective', num: 11, group: 'Distributed memory', title: 'MPI Collective Communication', summary: 'Broadcast, scatter, gather, reduce and barrier.', component: CollectiveModule, tech: ['Open MPI'] },
  { id: 'mpi-ring', num: 12, group: 'Distributed memory', title: 'MPI Ring Communication', summary: 'Token passing around a logical ring of processes.', component: RingModule, tech: ['Open MPI'] },
  { id: 'deadlock', num: 13, group: 'Distributed memory', title: 'Deadlock Demonstration and Avoidance', summary: 'A send/send deadlock and three ways to avoid it.', component: DeadlockModule, tech: ['Open MPI'] },
  { id: 'load-balancing', num: 14, group: 'Algorithms', title: 'Load Balancing and Scheduling', summary: 'Static vs dynamic assignment, idle time and imbalance.', component: LoadBalanceModule, tech: ['Pthreads'] },
  { id: 'matmul', num: 15, group: 'Algorithms', title: 'Parallel Matrix Multiplication', summary: 'Row/block work distribution with Pthreads, OpenMP and MPI.', component: MatMulModule, tech: ['Pthreads', 'OpenMP', 'Open MPI'] },
  { id: 'performance', num: 16, group: 'Analysis', title: 'Performance Analysis', summary: 'Runtime, speedup, efficiency, overhead and correctness.', component: PerformanceModule, tech: ['All'] },
  { id: 'cuda', num: 17, group: 'Optional extension', title: 'GPU and CUDA Processing', summary: 'Grid/block/thread organisation for vector addition (optional).', component: CudaModule, tech: ['CUDA'], optional: true },
]

export const GROUPS = ['Foundations', 'Algorithms', 'Synchronization', 'Shared memory', 'Distributed memory', 'Analysis', 'Optional extension']

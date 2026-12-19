/* Module 6: Producer-consumer with a bounded buffer (semaphores + mutex).
 * usage: prodcons <semaphore|condvar> <producers> <consumers> <buffer_size> <items_per_producer> */
#include "common.h"
#include <pthread.h>
#include <semaphore.h>

static int *buf, cap, head = 0, tail = 0, count = 0, use_cv;
static long per_prod, produced_sum = 0, consumed_sum = 0, consumed_n = 0, total_items;
static long full_waits = 0, empty_waits = 0;
static sem_t empty_slots, full_slots;
static pthread_mutex_t m = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t not_full = PTHREAD_COND_INITIALIZER, not_empty = PTHREAD_COND_INITIALIZER;

static void put(int v) {
    if (use_cv) {
        pthread_mutex_lock(&m);
        while (count == cap) { full_waits++; pthread_cond_wait(&not_full, &m); }
    } else {
        if (sem_trywait(&empty_slots) != 0) {
            __atomic_fetch_add(&full_waits, 1, __ATOMIC_RELAXED);
            sem_wait(&empty_slots);
        }
        pthread_mutex_lock(&m);
    }
    buf[tail] = v; tail = (tail + 1) % cap; count++;
    produced_sum += v;
    if (use_cv) { pthread_cond_signal(&not_empty); pthread_mutex_unlock(&m); }
    else { pthread_mutex_unlock(&m); sem_post(&full_slots); }
}

/* returns 0 when all items are consumed */
static int take(int *v) {
    if (use_cv) {
        pthread_mutex_lock(&m);
        while (count == 0 && consumed_n < total_items) { empty_waits++; pthread_cond_wait(&not_empty, &m); }
        if (consumed_n >= total_items) { pthread_cond_broadcast(&not_empty); pthread_mutex_unlock(&m); return 0; }
    } else {
        if (sem_trywait(&full_slots) != 0) {
            __atomic_fetch_add(&empty_waits, 1, __ATOMIC_RELAXED);
            sem_wait(&full_slots);
        }
        pthread_mutex_lock(&m);
        if (count == 0) { pthread_mutex_unlock(&m); return 0; } /* poison wake-up */
    }
    *v = buf[head]; head = (head + 1) % cap; count--;
    consumed_sum += *v; consumed_n++;
    if (use_cv) {
        pthread_cond_signal(&not_full);
        if (consumed_n >= total_items) pthread_cond_broadcast(&not_empty);
        pthread_mutex_unlock(&m);
    } else { pthread_mutex_unlock(&m); sem_post(&empty_slots); }
    return 1;
}

static void *producer(void *arg) {
    int id = *(int *)arg;
    for (long i = 0; i < per_prod; i++) put(id * 100000 + (int)i + 1);
    printf("producer %d finished (%ld items)\n", id, per_prod);
    return NULL;
}

static long eaten[64];
static void *consumer(void *arg) {
    int id = *(int *)arg, v;
    while (take(&v)) eaten[id]++;
    return NULL;
}

int main(int argc, char **argv) {
    const char *variant = arg_str(argc, argv, 1, "semaphore");
    int np = (int)arg_long(argc, argv, 2, 2), nc = (int)arg_long(argc, argv, 3, 2);
    cap = (int)arg_long(argc, argv, 4, 5);
    per_prod = arg_long(argc, argv, 5, 10000);
    if (np < 1 || nc < 1 || np > 32 || nc > 32 || cap < 1 || cap > 100000 || per_prod < 1) die("invalid arguments");
    use_cv = !strcmp(variant, "condvar");
    if (!use_cv && strcmp(variant, "semaphore")) die("unknown variant");
    total_items = per_prod * np;
    buf = malloc(cap * sizeof(int));
    sem_init(&empty_slots, 0, cap);
    sem_init(&full_slots, 0, 0);

    pthread_t pt[32], ct[32]; int ids[32];
    for (int i = 0; i < 32; i++) ids[i] = i;
    double t0 = now_ms();
    for (int i = 0; i < nc; i++) pthread_create(&ct[i], NULL, consumer, &ids[i]);
    for (int i = 0; i < np; i++) pthread_create(&pt[i], NULL, producer, &ids[i]);
    for (int i = 0; i < np; i++) pthread_join(pt[i], NULL);
    if (!use_cv) {
        /* all items are already in the buffer or consumed: post one extra "poison" permit
         * per consumer; a consumer that wakes and finds the buffer empty exits. */
        for (int i = 0; i < nc; i++) sem_post(&full_slots);
    }
    for (int i = 0; i < nc; i++) pthread_join(ct[i], NULL);
    double ms = now_ms() - t0;

    for (int i = 0; i < nc; i++) printf("consumer %d consumed %ld items\n", i, eaten[i]);
    printf("Produced sum = %ld, consumed sum = %ld\n", produced_sum, consumed_sum);
    printf("Producer waits on full buffer: %ld, consumer waits on empty buffer: %ld\n", full_waits, empty_waits);
    int ok = produced_sum == consumed_sum && consumed_n == total_items;
    printf("@@RESULT {\"time_ms\":%.4f,\"workers\":%d,\"items\":%ld,\"full_waits\":%ld,\"empty_waits\":%ld,\"correct\":%s}\n",
           ms, np + nc, consumed_n, full_waits, empty_waits, ok ? "true" : "false");
    return 0;
}

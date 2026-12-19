/* Module 4: Race condition on a shared counter.
 * usage: race <unsafe|mutex|atomic> <increments_per_thread> <threads> */
#include "common.h"
#include <pthread.h>
#include <stdatomic.h>

static volatile long counter = 0;
static atomic_long acounter = 0;
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static long iters;
static int mode; /* 0 unsafe, 1 mutex, 2 atomic */

static void *worker(void *arg) {
    (void)arg;
    for (long i = 0; i < iters; i++) {
        if (mode == 0) {
            long tmp = counter;   /* read   */
            tmp = tmp + 1;        /* modify */
            counter = tmp;        /* write  -- another thread may have written in between */
        } else if (mode == 1) {
            pthread_mutex_lock(&lock);
            counter = counter + 1;
            pthread_mutex_unlock(&lock);
        } else {
            atomic_fetch_add(&acounter, 1);
        }
    }
    return NULL;
}

int main(int argc, char **argv) {
    const char *variant = arg_str(argc, argv, 1, "unsafe");
    iters = arg_long(argc, argv, 2, 1000000);
    int p = (int)arg_long(argc, argv, 3, 4);
    if (iters < 1 || p < 1 || p > 64) die("invalid arguments");
    if (!strcmp(variant, "unsafe")) mode = 0;
    else if (!strcmp(variant, "mutex")) mode = 1;
    else if (!strcmp(variant, "atomic")) mode = 2;
    else die("unknown variant");

    pthread_t th[64];
    double t0 = now_ms();
    for (int i = 0; i < p; i++) pthread_create(&th[i], NULL, worker, NULL);
    for (int i = 0; i < p; i++) pthread_join(th[i], NULL);
    double ms = now_ms() - t0;

    long actual = (mode == 2) ? atomic_load(&acounter) : counter;
    long expected = iters * p;
    printf("Threads: %d, increments each: %ld\n", p, iters);
    printf("Expected: %ld\nActual:   %ld\nLost updates: %ld\n", expected, actual, expected - actual);
    printf("@@RESULT {\"time_ms\":%.4f,\"workers\":%d,\"expected\":%ld,\"actual\":%ld,\"lost\":%ld,\"correct\":%s}\n",
           ms, p, expected, actual, expected - actual, actual == expected ? "true" : "false");
    return 0;
}

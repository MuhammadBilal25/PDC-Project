/* Module 5: Mutexes and semaphores.
 * usage: semaphore <mutex|semaphore> <threads> <permits> <rounds>
 * Each thread repeatedly enters a protected section. We record the maximum
 * number of threads observed inside at once: 1 for a mutex, <= permits for a semaphore. */
#include "common.h"
#include <pthread.h>
#include <semaphore.h>

static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER, stat_lock = PTHREAD_MUTEX_INITIALIZER;
static sem_t sem;
static int use_sem, rounds, inside = 0, max_inside = 0;
static long entries = 0;

static void enter_stats(int d) {
    pthread_mutex_lock(&stat_lock);
    inside += d;
    if (inside > max_inside) max_inside = inside;
    if (d > 0) entries++;
    pthread_mutex_unlock(&stat_lock);
}

static void *worker(void *arg) {
    int id = *(int *)arg;
    for (int r = 0; r < rounds; r++) {
        if (use_sem) sem_wait(&sem); else pthread_mutex_lock(&lock);
        enter_stats(+1);
        if (r == 0) printf("thread %d acquired (%s)\n", id, use_sem ? "sem_wait" : "lock");
        nanosleep(&(struct timespec){0, 200000}, NULL); /* use the shared resource (0.2 ms) */
        enter_stats(-1);
        if (use_sem) sem_post(&sem); else pthread_mutex_unlock(&lock);
    }
    return NULL;
}

int main(int argc, char **argv) {
    const char *variant = arg_str(argc, argv, 1, "mutex");
    int p = (int)arg_long(argc, argv, 2, 6);
    int permits = (int)arg_long(argc, argv, 3, 2);
    rounds = (int)arg_long(argc, argv, 4, 50);
    if (p < 1 || p > 64 || permits < 1 || permits > 64 || rounds < 1 || rounds > 10000) die("invalid arguments");
    use_sem = !strcmp(variant, "semaphore");
    if (!use_sem && strcmp(variant, "mutex")) die("unknown variant");
    if (use_sem) sem_init(&sem, 0, permits); else permits = 1;

    pthread_t th[64]; int ids[64];
    double t0 = now_ms();
    for (int i = 0; i < p; i++) { ids[i] = i; pthread_create(&th[i], NULL, worker, &ids[i]); }
    for (int i = 0; i < p; i++) pthread_join(th[i], NULL);
    double ms = now_ms() - t0;

    printf("Entries into protected section: %ld\n", entries);
    printf("Maximum threads inside at once: %d (limit %d)\n", max_inside, permits);
    printf("@@RESULT {\"time_ms\":%.4f,\"workers\":%d,\"permits\":%d,\"max_inside\":%d,\"entries\":%ld,\"correct\":%s}\n",
           ms, p, permits, max_inside, entries, max_inside <= permits ? "true" : "false");
    return 0;
}

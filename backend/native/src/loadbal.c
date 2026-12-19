/* Module 14: Load balancing and scheduling.
 * usage: loadbal <static|dynamic> <tasks> <threads> <imbalance%>
 * Tasks have uneven costs. Static assignment gives each thread a fixed block of
 * tasks; dynamic assignment lets idle threads grab the next task from a shared queue. */
#include "common.h"
#include <math.h>
#include <pthread.h>

static int ntasks, p, dynamic_mode, *cost;
static int next_task = 0;
static pthread_mutex_t qlock = PTHREAD_MUTEX_INITIALIZER;
static double busy[64], finish[64], t_start;
static int done_count[64];
static volatile double sink;

static void do_task(int t) {
    double x = 0;
    for (long k = 0; k < (long)cost[t] * 20000; k++) x += sqrt((double)k);
    sink = x;
}

static void *worker(void *arg) {
    int id = *(int *)arg;
    if (!dynamic_mode) {
        int lo = ntasks * id / p, hi = ntasks * (id + 1) / p;
        for (int t = lo; t < hi; t++) { double a = now_ms(); do_task(t); busy[id] += now_ms() - a; done_count[id]++; }
    } else {
        for (;;) {
            pthread_mutex_lock(&qlock);
            int t = next_task < ntasks ? next_task++ : -1;
            pthread_mutex_unlock(&qlock);
            if (t < 0) break;
            double a = now_ms(); do_task(t); busy[id] += now_ms() - a; done_count[id]++;
        }
    }
    finish[id] = now_ms() - t_start;
    return NULL;
}

int main(int argc, char **argv) {
    const char *variant = arg_str(argc, argv, 1, "static");
    ntasks = (int)arg_long(argc, argv, 2, 64);
    p = (int)arg_long(argc, argv, 3, 4);
    int imb = (int)arg_long(argc, argv, 4, 80);
    if (ntasks < 1 || ntasks > 10000 || p < 1 || p > 64 || imb < 0 || imb > 100) die("invalid arguments");
    dynamic_mode = !strcmp(variant, "dynamic");
    if (!dynamic_mode && strcmp(variant, "static")) die("unknown variant");

    /* first tasks are heavy when imbalance is high: the classic case where static blocks are unfair */
    cost = malloc(sizeof(int) * ntasks);
    unsigned s = 3;
    for (int t = 0; t < ntasks; t++) {
        int base = 10 + (int)(lcg(&s) % 10);
        cost[t] = (t < ntasks / 4) ? base + base * imb / 10 : base;
    }

    pthread_t th[64]; int ids[64];
    t_start = now_ms();
    for (int i = 0; i < p; i++) { ids[i] = i; pthread_create(&th[i], NULL, worker, &ids[i]); }
    for (int i = 0; i < p; i++) pthread_join(th[i], NULL);
    double ms = now_ms() - t_start;

    double maxb = 0, sumb = 0;
    for (int i = 0; i < p; i++) { sumb += busy[i]; if (busy[i] > maxb) maxb = busy[i]; }
    double imbalance = maxb > 0 ? (maxb / (sumb / p) - 1.0) * 100.0 : 0;
    for (int i = 0; i < p; i++)
        printf("thread %d: %d tasks, busy %.2f ms, idle %.2f ms\n", i, done_count[i], busy[i], ms - busy[i]);
    printf("Completion time %.2f ms, load imbalance %.1f%%\n", ms, imbalance);
    printf("@@RESULT {\"time_ms\":%.4f,\"workers\":%d,\"imbalance_pct\":%.2f,\"correct\":true,\"threads\":[", ms, p, imbalance);
    for (int i = 0; i < p; i++)
        printf("%s{\"id\":%d,\"tasks\":%d,\"busy_ms\":%.3f,\"idle_ms\":%.3f}", i ? "," : "", i, done_count[i], busy[i], ms - busy[i]);
    printf("]}\n");
    return 0;
}

/* ParallelLab - shared helpers for native programs.
 * Every program prints human-readable output, then exactly one final line:
 *   @@RESULT {json}
 * which the FastAPI backend parses into a structured result. */
#ifndef PL_COMMON_H
#define PL_COMMON_H
#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

static inline double now_ms(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return ts.tv_sec * 1000.0 + ts.tv_nsec / 1e6;
}

static inline long arg_long(int argc, char **argv, int i, long def) {
    return (argc > i) ? strtol(argv[i], NULL, 10) : def;
}

static inline const char *arg_str(int argc, char **argv, int i, const char *def) {
    return (argc > i) ? argv[i] : def;
}

/* Simple deterministic PRNG so sequential and parallel runs use identical input. */
static inline unsigned int lcg(unsigned int *s) {
    *s = *s * 1103515245u + 12345u;
    return (*s >> 1) & 0x7fffffff;
}

static inline void die(const char *msg) {
    fprintf(stderr, "error: %s\n", msg);
    exit(2);
}

#endif

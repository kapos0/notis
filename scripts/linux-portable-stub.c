#define _GNU_SOURCE
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/file.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

#define TRAILER_MAGIC "NOTIS_PORTABLE1"
#define TRAILER_SIZE 64

typedef struct {
    char magic[16];
    uint64_t payload_offset;
    uint64_t payload_length;
    char build_id[16];
    char version[16];
} NotisTrailer;

static uint64_t read_le64(const unsigned char *buf) {
    uint64_t v = 0;
    for (int i = 7; i >= 0; i--) {
        v = (v << 8) | buf[i];
    }
    return v;
}

static int read_trailer(int fd, NotisTrailer *out) {
    unsigned char raw[TRAILER_SIZE];
    if (lseek(fd, -TRAILER_SIZE, SEEK_END) < 0) {
        return -1;
    }
    ssize_t n = read(fd, raw, TRAILER_SIZE);
    if (n != TRAILER_SIZE) {
        return -1;
    }
    if (memcmp(raw, TRAILER_MAGIC, 16) != 0) {
        return -1;
    }
    memcpy(out->magic, raw, 16);
    out->payload_offset = read_le64(raw + 16);
    out->payload_length = read_le64(raw + 24);
    memcpy(out->build_id, raw + 32, 16);
    memcpy(out->version, raw + 48, 16);
    return 0;
}

static int mkdir_p(const char *dir) {
    char tmp[PATH_MAX];
    size_t len = strlen(dir);
    if (len == 0 || len >= sizeof(tmp)) return -1;
    memcpy(tmp, dir, len + 1);
    if (tmp[len - 1] == '/' && len > 1) tmp[len - 1] = '\0';

    for (char *p = tmp + 1; *p; p++) {
        if (*p == '/') {
            *p = '\0';
            if (mkdir(tmp, 0755) != 0 && errno != EEXIST) return -1;
            *p = '/';
        }
    }
    if (mkdir(tmp, 0755) != 0 && errno != EEXIST) return -1;
    return 0;
}

static int rm_rf(const char *path) {
    struct stat st;
    if (lstat(path, &st) != 0) return 0;
    if (!S_ISDIR(st.st_mode)) {
        return unlink(path);
    }
    DIR *d = opendir(path);
    if (!d) return -1;
    struct dirent *ent;
    char child[PATH_MAX];
    while ((ent = readdir(d)) != NULL) {
        if (strcmp(ent->d_name, ".") == 0 || strcmp(ent->d_name, "..") == 0) continue;
        int written = snprintf(child, sizeof(child), "%s/%s", path, ent->d_name);
        if (written > 0 && (size_t)written < sizeof(child)) {
            rm_rf(child);
        }
    }
    closedir(d);
    return rmdir(path);
}

static void prune_old_builds(const char *base_dir, const char *keep_name) {
    DIR *d = opendir(base_dir);
    if (!d) return;
    struct dirent *ent;
    char child[PATH_MAX];
    while ((ent = readdir(d)) != NULL) {
        if (strcmp(ent->d_name, ".") == 0 || strcmp(ent->d_name, "..") == 0) continue;
        if (ent->d_name[0] == '.') continue;
        if (strcmp(ent->d_name, keep_name) == 0) continue;
        if (strstr(ent->d_name, ".tmp.") != NULL) continue;
        int written = snprintf(child, sizeof(child), "%s/%s", base_dir, ent->d_name);
        if (written > 0 && (size_t)written < sizeof(child)) {
            rm_rf(child);
        }
    }
    closedir(d);
}

static int is_writable_cache_base(const char *dir) {
    if (mkdir_p(dir) != 0) return 0;
    return access(dir, W_OK | X_OK) == 0;
}

static int resolve_cache_base(char *out, size_t out_size) {
    const char *xdg = getenv("XDG_CACHE_HOME");
    if (xdg && xdg[0] == '/') {
        if (snprintf(out, out_size, "%s/notis-portable", xdg) < (int)out_size &&
            is_writable_cache_base(out)) {
            return 0;
        }
    }
    const char *home = getenv("HOME");
    if (home && home[0] == '/') {
        if (snprintf(out, out_size, "%s/.cache/notis-portable", home) < (int)out_size &&
            is_writable_cache_base(out)) {
            return 0;
        }
    }
    if (snprintf(out, out_size, "/tmp/notis-portable-%u", (unsigned)getuid()) < (int)out_size &&
        is_writable_cache_base(out)) {
        return 0;
    }
    return -1;
}

static int extract_payload(int self_fd, uint64_t offset, uint64_t length, const char *dest_dir) {
    if (mkdir_p(dest_dir) != 0) return -1;
    if (lseek(self_fd, (off_t)offset, SEEK_SET) < 0) return -1;

    int pipefd[2];
    if (pipe(pipefd) != 0) return -1;

    pid_t pid = fork();
    if (pid < 0) {
        close(pipefd[0]);
        close(pipefd[1]);
        return -1;
    }

    if (pid == 0) {
        close(pipefd[1]);
        if (dup2(pipefd[0], STDIN_FILENO) < 0) _exit(127);
        close(pipefd[0]);
        execlp("tar", "tar", "-xzf", "-", "-C", dest_dir, (char *)NULL);
        _exit(127);
    }

    close(pipefd[0]);
    unsigned char buf[65536];
    uint64_t remaining = length;
    int write_err = 0;

    while (remaining > 0) {
        size_t chunk = remaining > sizeof(buf) ? sizeof(buf) : (size_t)remaining;
        ssize_t r = read(self_fd, buf, chunk);
        if (r <= 0) {
            if (r < 0 && errno == EINTR) continue;
            write_err = 1;
            break;
        }
        size_t off = 0;
        while (off < (size_t)r) {
            ssize_t w = write(pipefd[1], buf + off, (size_t)r - off);
            if (w <= 0) {
                if (w < 0 && errno == EINTR) continue;
                write_err = 1;
                break;
            }
            off += (size_t)w;
        }
        if (write_err) break;
        remaining -= (uint64_t)r;
    }

    close(pipefd[1]);
    int status = 0;
    while (waitpid(pid, &status, 0) < 0) {
        if (errno != EINTR) break;
    }

    if (write_err || !WIFEXITED(status) || WEXITSTATUS(status) != 0) {
        return -1;
    }
    return 0;
}

static int file_equals_char(const char *path, char expected) {
    int fd = open(path, O_RDONLY);
    if (fd < 0) return 0;
    char ch = 0;
    ssize_t n = read(fd, &ch, 1);
    close(fd);
    return n == 1 && ch == expected;
}

static int needs_no_sandbox(const char *app_dir) {
    const char *force_sandbox = getenv("NOTIS_FORCE_SANDBOX");
    if (force_sandbox && strcmp(force_sandbox, "1") == 0) return 0;

    int userns_blocked =
        file_equals_char("/proc/sys/kernel/apparmor_restrict_unprivileged_userns", '1') ||
        file_equals_char("/proc/sys/kernel/unprivileged_userns_clone", '0');

    if (!userns_blocked) return 0;

    char sandbox_path[PATH_MAX + 64];
    snprintf(sandbox_path, sizeof(sandbox_path), "%s/chrome-sandbox", app_dir);
    struct stat st;
    if (stat(sandbox_path, &st) == 0 && st.st_uid == 0 && (st.st_mode & S_ISUID)) {
        return 0;
    }
    return 1;
}

int main(int argc, char **argv) {
    char self_path[PATH_MAX];
    if (!realpath("/proc/self/exe", self_path)) {
        perror("Notis: çalışma yolu okunamadı");
        return 1;
    }

    char self_dir[PATH_MAX];
    strncpy(self_dir, self_path, sizeof(self_dir) - 1);
    self_dir[sizeof(self_dir) - 1] = '\0';
    char *last_slash = strrchr(self_dir, '/');
    if (last_slash) {
        if (last_slash == self_dir) {
            self_dir[1] = '\0';
        } else {
            *last_slash = '\0';
        }
    }

    int self_fd = open(self_path, O_RDONLY);
    if (self_fd < 0) {
        perror("Notis: paket dosyası açılamadı");
        return 1;
    }

    NotisTrailer trailer;
    if (read_trailer(self_fd, &trailer) != 0) {
        fprintf(stderr, "Notis: taşınabilir paket üstbilgisi bozuk veya eksik.\n");
        close(self_fd);
        return 1;
    }

    char build_id[17];
    char version[17];
    memcpy(build_id, trailer.build_id, 16);
    build_id[16] = '\0';
    memcpy(version, trailer.version, 16);
    version[16] = '\0';

    char cache_base[PATH_MAX];
    if (resolve_cache_base(cache_base, sizeof(cache_base)) != 0) {
        fprintf(stderr, "Notis: yazılabilir önbellek dizini bulunamadı.\n");
        close(self_fd);
        return 1;
    }

    if (argc == 2 && strcmp(argv[1], "--portable-version") == 0) {
        printf("Notis %s (Linux Portable, build %s)\n", version, build_id);
        close(self_fd);
        return 0;
    }

    if (argc == 2 && strcmp(argv[1], "--portable-help") == 0) {
        printf(
            "Notis %s — Taşınabilir Linux Sürümü\n\n"
            "Kullanım:\n"
            "  %s                    Uygulamayı başlat\n"
            "  %s --portable-version Sürüm bilgisini göster\n"
            "  %s --portable-clean   Çalışma zamanı önbelleğini temizle\n\n"
            "Notlarınız ve ayarlarınız çalıştırılabilir dosyanın yanındaki\n"
            "Notis-Data/ klasöründe saklanır.\n",
            version, argv[0], argv[0], argv[0]);
        close(self_fd);
        return 0;
    }

    if (argc == 2 && strcmp(argv[1], "--portable-clean") == 0) {
        rm_rf(cache_base);
        printf("Notis çalışma zamanı önbelleği temizlendi: %s\n", cache_base);
        close(self_fd);
        return 0;
    }

    char app_dir[PATH_MAX + 32];
    char ready_file[PATH_MAX + 48];
    char exec_bin[PATH_MAX + 48];
    snprintf(app_dir, sizeof(app_dir), "%s/%s", cache_base, build_id);
    snprintf(ready_file, sizeof(ready_file), "%s/.ready", app_dir);
    snprintf(exec_bin, sizeof(exec_bin), "%s/notis", app_dir);

    if (access(ready_file, F_OK) != 0 || access(exec_bin, X_OK) != 0) {
        char lock_path[PATH_MAX + 48];
        snprintf(lock_path, sizeof(lock_path), "%s/.lock-%s", cache_base, build_id);
        int lock_fd = open(lock_path, O_CREAT | O_RDWR, 0600);
        if (lock_fd >= 0) {
            (void)flock(lock_fd, LOCK_EX);
        }

        if (access(ready_file, F_OK) != 0 || access(exec_bin, X_OK) != 0) {
            char tmp_dir[PATH_MAX + 64];
            snprintf(tmp_dir, sizeof(tmp_dir), "%s/%s.tmp.%ld", cache_base, build_id, (long)getpid());
            rm_rf(tmp_dir);

            if (extract_payload(self_fd, trailer.payload_offset, trailer.payload_length, tmp_dir) != 0) {
                rm_rf(tmp_dir);
                if (lock_fd >= 0) {
                    flock(lock_fd, LOCK_UN);
                    close(lock_fd);
                }
                fprintf(stderr, "Notis: uygulama paketi açılamadı (tar/gzip gerekli).\n");
                close(self_fd);
                return 1;
            }

            char tmp_ready[PATH_MAX + 80];
            snprintf(tmp_ready, sizeof(tmp_ready), "%s/.ready", tmp_dir);
            int rfd = open(tmp_ready, O_CREAT | O_WRONLY | O_TRUNC, 0644);
            if (rfd >= 0) close(rfd);

            rm_rf(app_dir);
            if (rename(tmp_dir, app_dir) != 0) {
                rm_rf(tmp_dir);
                if (lock_fd >= 0) {
                    flock(lock_fd, LOCK_UN);
                    close(lock_fd);
                }
                perror("Notis: çalışma dizini hazırlanamadı");
                close(self_fd);
                return 1;
            }

            prune_old_builds(cache_base, build_id);
        }

        if (lock_fd >= 0) {
            flock(lock_fd, LOCK_UN);
            close(lock_fd);
        }
    }

    close(self_fd);

    setenv("NOTIS_PORTABLE_DIR", self_dir, 1);
    setenv("NOTIS_PORTABLE_FILE", self_path, 1);
    unsetenv("ELECTRON_RUN_AS_NODE");

    int add_no_sandbox = needs_no_sandbox(app_dir);
    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "--no-sandbox") == 0) {
            add_no_sandbox = 0;
            break;
        }
    }

    int extra = add_no_sandbox ? 1 : 0;
    char **new_argv = calloc((size_t)(argc + extra + 1), sizeof(char *));
    if (!new_argv) {
        fprintf(stderr, "Notis: bellek yetersiz.\n");
        return 1;
    }

    int idx = 0;
    new_argv[idx++] = exec_bin;
    if (add_no_sandbox) {
        new_argv[idx++] = "--no-sandbox";
    }
    for (int i = 1; i < argc; i++) {
        new_argv[idx++] = argv[i];
    }
    new_argv[idx] = NULL;

    execv(exec_bin, new_argv);
    perror("Notis: uygulama başlatılamadı");
    free(new_argv);
    return 1;
}

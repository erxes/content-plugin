/*
 * Preloaded into Chromium on CI (E2E_NO_NETLINK in playwright.config.ts). CI's runners share one
 * Docker host, so other jobs' stacks add and remove bridges and veths while the specs run.
 * Chromium watches them on a NETLINK_ROUTE socket and fails every request in flight with
 * net::ERR_NETWORK_CHANGED, localhost ones too. Without the socket it takes the network as
 * always online, which a run against a local stack is.
 */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <errno.h>
#include <linux/netlink.h>
#include <sys/socket.h>

int socket(int domain, int type, int protocol) {
  static int (*next)(int, int, int);

  if (domain == AF_NETLINK && protocol == NETLINK_ROUTE) {
    errno = EAFNOSUPPORT;
    return -1;
  }

  if (!next) next = (int (*)(int, int, int))dlsym(RTLD_NEXT, "socket");

  return next(domain, type, protocol);
}

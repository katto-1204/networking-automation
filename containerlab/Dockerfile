FROM debian:bookworm-slim
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends iproute2 iputils-ping openssh-server python3 sudo && rm -f /etc/ssh/ssh_host_* && useradd -m -s /bin/sh netadmin && echo 'netadmin ALL=(root) NOPASSWD: /usr/bin/python3 -I /opt/node.py' > /etc/sudoers.d/netops
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends frr && sed -i 's/^ospfd=no/ospfd=yes/' /etc/frr/daemons
COPY node.py routing.py /opt/
COPY boot.sh /opt/boot.sh
ENTRYPOINT ["/bin/bash","/opt/boot.sh"]

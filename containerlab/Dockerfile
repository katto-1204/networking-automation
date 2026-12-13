FROM debian:bookworm-slim
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends iproute2 iputils-ping openssh-server python3 sudo && rm -f /etc/ssh/ssh_host_* && useradd -m -s /bin/sh netadmin && echo 'netadmin ALL=(root) NOPASSWD: /usr/bin/python3 -I /opt/node.py' > /etc/sudoers.d/netops
COPY node.py /opt/node.py
COPY boot.sh /opt/boot.sh
ENTRYPOINT ["/bin/bash","/opt/boot.sh"]

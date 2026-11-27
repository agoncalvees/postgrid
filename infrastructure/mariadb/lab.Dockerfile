FROM mariadb:11.8.6

RUN apt-get update \
    && apt-get install -y --no-install-recommends apache2-utils openssl \
    && rm -rf /var/lib/apt/lists/*

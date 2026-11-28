FROM mariadb:11.8.6@sha256:78a5047d3ba33975f183f183c2464cc7f1eab13ec8667e57cc9a5821d6da7577

RUN apt-get update \
    && apt-get install -y --no-install-recommends apache2-utils openssl \
    && rm -rf /var/lib/apt/lists/*

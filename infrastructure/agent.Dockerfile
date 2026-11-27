FROM --platform=$BUILDPLATFORM golang:1.25-bookworm AS builder
ARG TARGETARCH
WORKDIR /src
COPY agent/go.mod agent/go.sum ./
RUN go mod download
COPY agent/*.go ./
RUN CGO_ENABLED=0 GOOS=linux GOARCH="$TARGETARCH" go build -trimpath -ldflags="-s -w" -o /agent .

FROM debian:13-slim
COPY --from=builder /agent /usr/local/bin/postgrid-agent
USER 65532:65532
ENTRYPOINT ["/usr/local/bin/postgrid-agent"]

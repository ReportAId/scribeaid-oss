
# Grab environment variables or set defaults
WEBSOCKET_URL ?= ws://localhost:8099
API_URL ?= http://localhost:8099

build-web:
	docker build . --target web --tag reportscribe-web:latest \
		--build-arg API_URL=${API_URL} \
		--build-arg WEBSOCKET_URL=${WEBSOCKET_URL}

run-web:
	docker run --rm -p 3002:3000 reportscribe-web:latest \


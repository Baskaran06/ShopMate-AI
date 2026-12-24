FROM openjdk:22-jdk
WORKDIR /opt/shopmate
COPY target/shopmate-ai-0.1.0-SNAPSHOT.jar app.jar
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java","-jar","app.jar"]

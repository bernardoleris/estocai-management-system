package br.com.system.services;

import br.com.system.support.AbstractIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

class NotificationStreamRedisRelayTest extends AbstractIntegrationTest {
    @Autowired
    private NotificationStreamService notificationStreamService;

    @Autowired
    private RedisConnectionFactory redisConnectionFactory;

    @Test
    void shouldRelayCommittedNotificationSignalToAnotherBackendListener() throws Exception {
        CountDownLatch received = new CountDownLatch(1);
        AtomicReference<String> receivedSignal = new AtomicReference<>();
        RedisMessageListenerContainer anotherBackend = new RedisMessageListenerContainer();
        anotherBackend.setConnectionFactory(redisConnectionFactory);
        anotherBackend.addMessageListener((message, pattern) -> {
            receivedSignal.set(new String(message.getBody(), StandardCharsets.UTF_8));
            received.countDown();
        }, new ChannelTopic(NotificationStreamService.CHANNEL));
        anotherBackend.afterPropertiesSet();
        anotherBackend.start();

        try {
            for (int attempt = 0; attempt < 20 && received.getCount() > 0; attempt++) {
                notificationStreamService.publishAfterCommit(List.of(501L), 900L + attempt);
                received.await(150, TimeUnit.MILLISECONDS);
            }

            assertThat(received.await(2, TimeUnit.SECONDS)).isTrue();
            assertThat(receivedSignal.get()).startsWith("501:").contains(":");
        } finally {
            anotherBackend.stop();
        }
    }
}

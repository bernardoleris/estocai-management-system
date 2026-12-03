package br.com.system.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.context.annotation.Bean;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import br.com.system.services.NotificationStreamService;

@Configuration
@EnableScheduling
public class NotificationStreamConfiguration {
    @Bean
    public RedisMessageListenerContainer notificationEventListenerContainer(
            RedisConnectionFactory connectionFactory,
            NotificationStreamService notificationStreamService) {
        RedisMessageListenerContainer container = new RedisMessageListenerContainer();
        container.setConnectionFactory(connectionFactory);
        container.addMessageListener(notificationStreamService, new ChannelTopic(NotificationStreamService.CHANNEL));
        return container;
    }
}

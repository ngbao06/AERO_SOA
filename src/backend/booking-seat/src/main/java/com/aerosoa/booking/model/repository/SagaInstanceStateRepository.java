package com.aerosoa.booking.model.repository;

import com.aerosoa.booking.model.entity.SagaInstanceState;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;
import java.util.UUID;

@Repository
public interface SagaInstanceStateRepository extends MongoRepository<SagaInstanceState, UUID> {
}
